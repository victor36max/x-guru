import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq, readEntityId } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-ws-"));
  const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    now: () => new Date("2026-12-26T12:00:00.000Z"),
    ssePollIntervalMs: 0,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return runtime;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Profile routes (/api/profile)", () => {
  it("updates profile, 3 topic pillars, and masked credentials", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/profile")).status).toBe(200);
    const patch = await app.request(
      jsonReq("/api/profile", "PATCH", {
        handle: "victor36max_",
        planTier: "premium_plus",
        followerCount: 67,
      }),
    );
    await expect(patch.json()).resolves.toMatchObject({ profile: { handle: "victor36max_" } });
    const topics = [
      { slot: 1, label: "Local-first", category: "money" },
      { slot: 2, label: "Building", category: "love" },
    ];
    expect((await app.request(jsonReq("/api/profile/topics", "PUT", { topics }))).status).toBe(200);
    const creds = await app.request(
      jsonReq("/api/profile/credentials", "PUT", { xapi: { bearerToken: "secret-1234" } }),
    );
    await expect(creds.json()).resolves.toMatchObject({
      credentials: { maskedBearerToken: "••••1234" },
    });
  });
});

describe("Today routes (/api/today)", () => {
  it("tracks 60-min sprint, tomorrow lines, and Day 1-30 quest progress", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/today")).status).toBe(200);
    expect(
      (await app.request(jsonReq("/api/today/sprint", "PATCH", { block1Completed: true }))).status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/today/tomorrow-lines", "POST", { line: "Deleted 4 services." }),
        )
      ).status,
    ).toBe(201);
    expect((await app.request("/api/today/quest")).status).toBe(200);
    expect(
      (await app.request(jsonReq("/api/today/quest/1", "PATCH", { status: "completed" }))).status,
    ).toBe(200);
  });
});

describe("Studio routes (/api/studio)", () => {
  it("runs lint, starters, bilingual cleaner, V2 miner, and prompts", async () => {
    const { app } = createTestServer();
    expect(
      (await app.request(jsonReq("/api/studio/lint", "POST", { text: "I paid $400 for a desk." })))
        .status,
    ).toBe(200);
    expect((await app.request("/api/studio/starters?category=life")).status).toBe(200);
    const clean = await app.request(
      jsonReq("/api/studio/bilingual/clean", "POST", { rawText: "i paid $400 #growth 🚀" }),
    );
    await expect(clean.json()).resolves.toMatchObject({ mode: "deterministic_offline" });
    const mine = await app.request(
      jsonReq("/api/studio/v2/mine", "POST", {
        comments: ["You forgot Poland!", "This is wrong because rent is 2x."],
      }),
    );
    await expect(mine.json()).resolves.toMatchObject({ youForgotCount: 1, thisIsWrongCount: 1 });
    expect(
      (
        await app.request(
          jsonReq("/api/studio/prompts/life_interview", "POST", { starterQuestionIndex: 1 }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/studio/prompts/attacking_hook", "POST", { firstLine: "Big news" }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Vault interviews & stories (/api/vault)", () => {
  it("manages interviews and story bank CRUD", async () => {
    const { app } = createTestServer();
    const ivId = await readEntityId(
      await app.request(jsonReq("/api/vault/interviews", "POST", { title: "Session 1" })),
      "session",
    );
    expect(
      (
        await app.request(
          jsonReq(`/api/vault/interviews/${ivId}/turns`, "POST", {
            role: "creator",
            rawText: "Quit in 2024",
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await app.request(`/api/vault/interviews/${ivId}/complete`, { method: "POST" })).status,
    ).toBe(200);
    const storyBody = {
      title: "WAL",
      rawNote: "n",
      sharpDetail: "5s timeout",
      onlyIKnowFact: "2 worktrees",
    };
    const stId = await readEntityId(
      await app.request(jsonReq("/api/vault/stories", "POST", storyBody)),
      "story",
    );
    expect((await app.request("/api/vault/stories")).status).toBe(200);
    expect((await app.request(`/api/vault/stories/${stId}`, { method: "DELETE" })).status).toBe(
      200,
    );
  });
});

describe("Vault intros & profile audit (/api/vault)", () => {
  it("creates and pins 4-line intros and runs 2-second profile audit", async () => {
    const { app } = createTestServer();
    const introBody = {
      line1Number: "12 years.",
      line2Role: "Founder.",
      line3Splinter: "Local tools.",
      line4Who: "Say hi.",
    };
    const introId = await readEntityId(
      await app.request(jsonReq("/api/vault/intros", "POST", introBody)),
      "intro",
    );
    expect((await app.request(`/api/vault/intros/${introId}/pin`, { method: "POST" })).status).toBe(
      200,
    );
    expect(
      (
        await app.request(
          jsonReq("/api/vault/profile-audit", "POST", { bioText: "Plain SQLite lessons." }),
        )
      ).status,
    ).toBe(200);
  });
});
