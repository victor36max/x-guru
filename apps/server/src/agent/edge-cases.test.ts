import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import {
  assertValidSessionId,
  listAgentSessions,
  loadAgentSession,
  resolveAgentSessionsDir,
} from "./session-store.js";
import { loadRobotSkills, resolveInvokedSkill } from "./skills.js";
import {
  FIXED_NOW,
  createTempDirTracker,
  execTool,
  getNestedId,
  readJsonRecord,
} from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-agent-edge-");

afterEach(() => {
  tempDirs.cleanup();
});

async function assertInvalidPayloadResponses(
  app: ReturnType<typeof createServerRuntime>["app"],
  sessionId: string,
) {
  const badThinking = await app.request("/api/agent/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ thinkingLevel: "ultra" }),
  });
  expect(badThinking.status).toBe(400);

  const badModel = await app.request(`/api/agent/sessions/${sessionId}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "hi", modelOverride: "bad" }),
  });
  expect(badModel.status).toBe(400);

  const badCtx = await app.request(`/api/agent/sessions/${sessionId}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "hi", context: "bad" }),
  });
  expect(badCtx.status).toBe(400);

  const badExtra = await app.request(`/api/agent/sessions/${sessionId}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "hi", context: { extra: "bad" } }),
  });
  expect(badExtra.status).toBe(400);
}

describe("Agent routes validation & 404 handling", () => {
  it("returns 400 on invalid payloads and 404 on missing sessions", async () => {
    const runtime = createServerRuntime({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    try {
      const createRes = await runtime.app.request("/api/agent/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const sessionId = getNestedId(await readJsonRecord(createRes), "session");
      await assertInvalidPayloadResponses(runtime.app, sessionId);

      const missingId = "ag_nonexistent_999";
      expect(
        (await runtime.app.request(`/api/agent/sessions/${missingId}`, { method: "DELETE" }))
          .status,
      ).toBe(404);
      expect(
        (await runtime.app.request(`/api/agent/sessions/${missingId}/abort`, { method: "POST" }))
          .status,
      ).toBe(404);
      expect(
        (
          await runtime.app.request(`/api/agent/sessions/${missingId}/model`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ thinkingLevel: "low" }),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await runtime.app.request(`/api/agent/sessions/${missingId}/turns`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: "hi" }),
          })
        ).status,
      ).toBe(404);
      expect(
        (await runtime.app.request(`/api/agent/sessions/${sessionId}/abort`, { method: "POST" }))
          .status,
      ).toBe(200);
    } finally {
      runtime.close();
    }
  });
});

function seedPublishedPosts(runtime: ReturnType<typeof createServerRuntime>) {
  const db = runtime.ctx.getDb();
  const pillars = db.repos.profile.setTopicPillars([
    { slot: 1, label: "Local-First", category: "money" },
  ]);
  const pillarId = pillars[0]?.id ?? null;
  const p1 = db.repos.posts.createScratchPost({
    body: "First published list post with real numbers: $5 VPS.",
    shape: "list",
    topicPillarId: pillarId,
  });
  const p2 = db.repos.posts.createScratchPost({
    body: "Breakout intro post: 10 years shipping local software.",
    kind: "intro",
    shape: "quadrant_chart",
    topicPillarId: pillarId,
  });
  const checks = {
    strangerLegible: true,
    stopForLineOne: true,
    clearSendability: true,
    onlyIKnowDetail: true,
    stayAndAnswerTwoHours: true,
  };
  db.repos.posts.recordFiveChecksGate(p1.id, checks, true);
  db.repos.posts.recordFiveChecksGate(p2.id, checks, true);
  db.repos.posts.publishPost(p1.id, { publishedAt: "2026-12-26T10:00:00.000Z" });
  db.repos.posts.publishPost(p2.id, { publishedAt: "2026-12-26T11:00:00.000Z" });
  db.repos.posts.updatePostMetrics(p1.id, { views: 200, bookmarks: 12, followsAttributed: 2 });
  db.repos.posts.updatePostMetrics(p2.id, {
    views: 5000,
    bookmarks: 100,
    followsAttributed: 40,
  });
}

describe("Session store & skills loader edge cases", () => {
  it("validates session IDs, skips corrupt JSON files, and resolves skills cleanly", () => {
    const dataDir = tempDirs.make();
    expect(() => assertValidSessionId("../bad")).toThrow(/Invalid agent session ID/u);
    const sessionsDir = resolveAgentSessionsDir(dataDir);
    mkdirSync(sessionsDir, { recursive: true });
    writeFileSync(join(sessionsDir, "corrupt.json"), "{not-json", "utf8");
    writeFileSync(
      join(sessionsDir, "incomplete.json"),
      JSON.stringify({ id: "incomplete" }),
      "utf8",
    );
    expect(loadAgentSession(dataDir, "corrupt")).toBeNull();
    expect(loadAgentSession(dataDir, "incomplete")).toBeNull();
    expect(listAgentSessions(dataDir)).toEqual([]);

    const skills = loadRobotSkills();
    expect(skills).toHaveLength(10);
    expect(resolveInvokedSkill(skills, "xguru-v2-miner", "mine replies").skill?.id).toBe(
      "xguru-v2-miner",
    );
    expect(resolveInvokedSkill(skills, undefined, "/hook-lab").cleanedMessage).toContain(
      "xguru-hook-lab",
    );
    expect(resolveInvokedSkill(skills, undefined, "/unknown-cmd hello").skill).toBeNull();
  });
});

describe("Published-post Lab tools", () => {
  it("computes batch outliers, topic-shape matrix, and runway breakouts for published posts", async () => {
    const runtime = createServerRuntime({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    try {
      seedPublishedPosts(runtime);
      const tools = runtime.ctx.getAgent().getTools();
      expect(
        (await execTool(tools, "xguru_batch_status", { batchNumber: 1 })).parsed,
      ).toMatchObject({ totalPublished: 2 });
      expect(
        (await execTool(tools, "xguru_matrix_status", { daysTesting: 14 })).parsed,
      ).toMatchObject({ topics: ["Local-First"] });
      expect((await execTool(tools, "xguru_runway_status")).parsed).toMatchObject({
        rollingMedian: 2600,
      });
      expect((await execTool(tools, "xguru_today")).isError).toBe(false);
    } finally {
      runtime.close();
    }
  });
});
