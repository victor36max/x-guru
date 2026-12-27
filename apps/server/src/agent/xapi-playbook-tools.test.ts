import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolvePlaybookChaptersDir } from "@x-guru/core/playbook";
import { saveLocalCredentials } from "@x-guru/core/xapi";
import { afterEach, describe, expect, it } from "vitest";
import { createServerContext } from "../context.js";
import { FIXED_NOW, createTempDirTracker, execTool, makeMockXApiFetch } from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-agent-xapi-pb-");

afterEach(() => {
  tempDirs.cleanup();
});

describe("Live X API tools — unconfigured guard", () => {
  it("reports x_api_credentials_missing when unconfigured without calling fetch", async () => {
    const fetchMock = makeMockXApiFetch();
    const ctx = createServerContext({
      dataDir: tempDirs.make(),
      env: {},
      fetchFn: fetchMock,
      now: FIXED_NOW,
    });
    const tools = ctx.getAgent().getTools();
    try {
      const missingCreds = await execTool(tools, "xguru_x_sync_profile", {
        handle: "demo_creator",
      });
      expect(missingCreds.isError).toBe(true);
      expect(missingCreds.parsed).toMatchObject({
        mode: "missing_credentials",
        reason: "x_api_credentials_missing",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      ctx.close();
    }
  });
});

describe("Live X API tools — sync, cache, trains, replies & budget", () => {
  it("syncs profile, serves SQLite cache hits, searches trains, fetches replies, and enforces budget", async () => {
    const dataDir = tempDirs.make();
    const fetchMock = makeMockXApiFetch();
    saveLocalCredentials({ xapi: { bearerToken: "test-bearer-token" } }, { dataDir });
    const ctx = createServerContext({ dataDir, env: {}, fetchFn: fetchMock, now: FIXED_NOW });
    const tools = ctx.getAgent().getTools();
    try {
      const liveSync = await execTool(tools, "xguru_x_sync_profile", { handle: "@demo_creator" });
      expect(liveSync.parsed).toMatchObject({
        ok: true,
        mode: "live",
        stageDiagnosis: { stage: "1k_10k", stageTier: "stage_2_winners", followerCount: 1450 },
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      expect((await execTool(tools, "xguru_x_sync_profile", {})).parsed).toMatchObject({
        ok: true,
        mode: "cache",
      });
      expect((await execTool(tools, "xguru_x_get_profile", {})).parsed).toMatchObject({
        ok: true,
        mode: "cache",
        profile: { username: "demo_creator", followersCount: 1450 },
      });
      expect(
        (await execTool(tools, "xguru_x_search_moving_trains", { query: "sqlite" })).parsed,
      ).toMatchObject({ ok: true, mode: "live", searchMode: "moving_trains", count: 1 });
      expect(
        (await execTool(tools, "xguru_x_get_post_replies", { conversationId: "p-1" })).parsed,
      ).toMatchObject({ ok: true, mode: "live", count: 1 });

      const ledger = ctx.getDb().repos.operations.listXApiLedger();
      expect(ledger.every((entry) => entry.triggeredBy === "agent")).toBe(true);

      ctx.getDb().repos.profile.updateProfile({ dailyCreditBudget: 4 });
      const overBudget = await execTool(tools, "xguru_x_search_moving_trains", {
        query: "over-budget-query",
      });
      expect(overBudget.isError).toBe(true);
      expect(overBudget.parsed).toMatchObject({ ok: false, mode: "budget_exceeded" });
    } finally {
      ctx.close();
    }
  });
});

describe("Live X API tools — winning_shapes mode", () => {
  it("supports winning_shapes mode with min_faves:1000 default", async () => {
    const dataDir = tempDirs.make();
    saveLocalCredentials({ xapi: { bearerToken: "test-bearer-token" } }, { dataDir });
    const ctx = createServerContext({
      dataDir,
      env: {},
      fetchFn: makeMockXApiFetch(),
      now: FIXED_NOW,
    });
    const tools = ctx.getAgent().getTools();
    try {
      const res = await execTool(tools, "xguru_x_search_moving_trains", {
        query: "sqlite",
        mode: "winning_shapes",
      });
      expect(res.parsed).toMatchObject({
        ok: true,
        searchMode: "winning_shapes",
        minFaves: 1000,
        builtQuery: "sqlite min_faves:1000 -is:retweet -is:reply",
      });
    } finally {
      ctx.close();
    }
  });
});

describe("3 OSS-clean Playbook Chapter tools", () => {
  it("supports OSS fallback, local verbatim overlay, ranked search, and path-traversal rejection", async () => {
    const dataDir = tempDirs.make();
    const ctx = createServerContext({ dataDir, env: {}, now: FIXED_NOW });
    const tools = ctx.getAgent().getTools();
    try {
      expect((await execTool(tools, "xguru_playbook_index")).parsed).toMatchObject({
        totalChapters: 27,
        localFullCount: 0,
        ossReferenceCount: 27,
      });
      expect(
        (await execTool(tools, "xguru_playbook_read_chapter", { chapter: "04" })).parsed,
      ).toMatchObject({
        chapter: "04",
        source: "oss_reference",
      });

      const chaptersDir = resolvePlaybookChaptersDir({ dataDir });
      mkdirSync(chaptersDir, { recursive: true });
      writeFileSync(
        join(chaptersDir, "04.md"),
        "# Local 04\nSpecial local marker quantum_splinter_99.",
        "utf8",
      );

      expect(
        (await execTool(tools, "xguru_playbook_read_chapter", { chapter: "04" })).parsed,
      ).toMatchObject({
        chapter: "04",
        source: "local_full",
      });
      expect(
        (await execTool(tools, "xguru_playbook_search", { query: "quantum_splinter_99" })).parsed,
      ).toMatchObject({
        totalMatches: 1,
        matches: [{ chapter: "04", source: "local_full" }],
      });
      expect(
        (await execTool(tools, "xguru_playbook_read_chapter", { chapter: "../../etc/passwd" }))
          .isError,
      ).toBe(true);
    } finally {
      ctx.close();
    }
  });
});
