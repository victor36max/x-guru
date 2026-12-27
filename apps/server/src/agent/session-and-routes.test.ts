import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { evaluateAgentBeforeToolCall } from "./policy.js";
import {
  type CapturedTurnCall,
  FIXED_NOW,
  createCaptureTurnStreamFn,
  createSlowAbortStreamFn,
  createTempDirTracker,
  createTextAndToolFakeStreamFn,
  getNestedId,
  makeFakeBeforeToolCtx,
  parseSseStreamText,
  readJsonRecord,
} from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-agent-routes-");

afterEach(() => {
  tempDirs.cleanup();
});

async function seedAndCreateSession(runtime: ReturnType<typeof createServerRuntime>) {
  runtime.ctx.getDb().repos.profile.updateProfile({
    handle: "solo_dev",
    followerCount: 250,
    planTier: "premium_plus",
    lastXSyncAt: "2026-12-26T11:55:00.000Z",
  });
  runtime.ctx.getDb().repos.profile.setTopicPillars([
    { slot: 1, label: "Local-First Engineering", category: "money" },
    { slot: 2, label: "SQLite Patterns", category: "arguing" },
  ]);

  const skillsRes = await runtime.app.request("/api/agent/skills");
  expect(skillsRes.status).toBe(200);
  const skillsBody = await readJsonRecord(skillsRes);
  expect(skillsBody["skills"]).toHaveLength(10);
  expect(skillsBody["quickActions"]).toHaveLength(4);

  const createRes = await runtime.app.request("/api/agent/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Hook Critique", thinkingLevel: "medium" }),
  });
  expect(createRes.status).toBe(201);
  return getNestedId(await readJsonRecord(createRes), "session");
}

async function runStageAndPersistenceFirstPhase(dataDir: string) {
  const capturedPrompts: string[] = [];
  const runtime1 = createServerRuntime({
    dataDir,
    env: {},
    now: FIXED_NOW,
    agentStreamFn: createTextAndToolFakeStreamFn(capturedPrompts),
  });
  try {
    const sessionId = await seedAndCreateSession(runtime1);
    const patchRes = await runtime1.app.request(`/api/agent/sessions/${sessionId}/model`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerId: "anthropic",
        modelId: "claude-sonnet-4-5",
        thinkingLevel: "high",
      }),
    });
    expect(patchRes.status).toBe(200);

    const turnRes = await runtime1.app.request(`/api/agent/sessions/${sessionId}/turns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "/hook-lab Attack my first line about SQLite WAL.",
        context: { workspace: "studio", tab: "hooks", draftText: "SQLite WAL is fast." },
      }),
    });
    expect(turnRes.status).toBe(200);
    expect(turnRes.headers.get("content-type")).toContain("text/event-stream");
    const eventNames = parseSseStreamText(await turnRes.text()).map((e) => e.event);
    expect(eventNames).toEqual(
      expect.arrayContaining([
        "turn_start",
        "thinking_delta",
        "tool_execution_start",
        "tool_execution_end",
        "text_delta",
        "turn_end",
      ]),
    );
    return { sessionId, prompt: capturedPrompts[0] ?? "" };
  } finally {
    runtime1.close();
  }
}

describe("Embedded Pi Agent SSE streaming & persistence", () => {
  it("streams SSE events, injects stage prompt + /hook-lab skill, switches model, and persists across reloads", async () => {
    const dataDir = tempDirs.make();
    const { sessionId, prompt } = await runStageAndPersistenceFirstPhase(dataDir);

    expect(prompt).toContain("@solo_dev");
    expect(prompt).toContain("stage_1_signal");
    expect(prompt).toContain("Local-First Engineering | SQLite Patterns");
    expect(prompt).toContain("2026-12-26T11:55:00.000Z");
    expect(prompt).toContain("xguru_x_sync_profile");
    expect(prompt).toContain("xguru_playbook_read_chapter");
    expect(prompt).toContain("Active Robot Skill Instructions: xguru-hook-lab (/hook-lab)");
    expect(prompt).toContain("Workspace: studio");

    const runtime2 = createServerRuntime({ dataDir, env: {}, now: FIXED_NOW });
    try {
      const listRes = await runtime2.app.request("/api/agent/sessions");
      expect(listRes.status).toBe(200);
      expect(await readJsonRecord(listRes)).toMatchObject({
        sessions: [{ id: sessionId, modelId: "claude-sonnet-4-5" }],
      });
      expect((await runtime2.app.request(`/api/agent/sessions/${sessionId}`)).status).toBe(200);
      expect(
        (await runtime2.app.request(`/api/agent/sessions/${sessionId}`, { method: "DELETE" }))
          .status,
      ).toBe(200);
      expect((await runtime2.app.request(`/api/agent/sessions/${sessionId}`)).status).toBe(404);
    } finally {
      runtime2.close();
    }
  });
});

describe("Embedded Pi Agent abort/cancel", () => {
  it("aborts an in-flight turn via POST /api/agent/sessions/:id/abort", async () => {
    const { streamFn, streamStarted } = createSlowAbortStreamFn();
    const runtime = createServerRuntime({
      dataDir: tempDirs.make(),
      env: {},
      now: FIXED_NOW,
      agentStreamFn: streamFn,
    });
    try {
      const createRes = await runtime.app.request("/api/agent/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Abort Test" }),
      });
      const sessionId = getNestedId(await readJsonRecord(createRes), "session");

      const turnPromise = runtime.app.request(`/api/agent/sessions/${sessionId}/turns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Long running turn" }),
      });
      await streamStarted;

      const abortRes = await runtime.app.request(`/api/agent/sessions/${sessionId}/abort`, {
        method: "POST",
      });
      expect(abortRes.status).toBe(200);
      expect(await readJsonRecord(abortRes)).toMatchObject({ sessionId, aborted: true });

      const events = parseSseStreamText(await (await turnPromise).text());
      expect(events.find((e) => e.event === "error")?.data).toMatchObject({ reason: "aborted" });
    } finally {
      runtime.close();
    }
  });
});

describe("HITL beforeToolCall policy", () => {
  it("blocks shell, autonomous X write actions, chart traversal, and playbook traversal", () => {
    const dataDir = tempDirs.make();
    expect(
      evaluateAgentBeforeToolCall(makeFakeBeforeToolCtx("bash", {}), () => dataDir),
    ).toMatchObject({
      block: true,
    });
    expect(
      evaluateAgentBeforeToolCall(makeFakeBeforeToolCtx("auto_post", {}), () => dataDir),
    ).toMatchObject({
      block: true,
    });
    expect(
      evaluateAgentBeforeToolCall(
        makeFakeBeforeToolCtx("xguru_post_workflow", { action: "publish" }),
        () => dataDir,
      ),
    ).toMatchObject({ block: true });
    expect(
      evaluateAgentBeforeToolCall(
        makeFakeBeforeToolCtx("xguru_reply_tools", { action: "auto_reply" }),
        () => dataDir,
      ),
    ).toMatchObject({ block: true });
    expect(
      evaluateAgentBeforeToolCall(
        makeFakeBeforeToolCtx("xguru_chart_render", { outPath: "../outside.png" }),
        () => dataDir,
      ),
    ).toMatchObject({ block: true });
    expect(
      evaluateAgentBeforeToolCall(
        makeFakeBeforeToolCtx("xguru_playbook_read_chapter", { chapter: "../../etc/passwd" }),
        () => dataDir,
      ),
    ).toMatchObject({ block: true });
    expect(
      evaluateAgentBeforeToolCall(makeFakeBeforeToolCtx("xguru_status", {}), () => dataDir),
    ).toBeUndefined();
  });
});

async function runSkillSwitchTurns(
  app: ReturnType<typeof createServerRuntime>["app"],
  sessionId: string,
) {
  const postTurn = async (payload: Record<string, unknown>) => {
    const res = await app.request(`/api/agent/sessions/${sessionId}/turns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(200);
    await res.text();
  };
  await postTurn({ message: "/hook-lab Attack my first line." });
  await postTurn({ message: "/life-interviewer Ask me about local-first software." });
  await postTurn({ message: "Follow-up answer without slash command." });
  await postTurn({
    skillId: "xguru-v2-miner",
    message: "/hook-lab Explicit skillId should override slash.",
  });
}

describe("Mid-session slash-command skill switching", () => {
  it("resolves precedence as explicit skillId > slash command > existing activeSkillId", async () => {
    const captured: CapturedTurnCall[] = [];
    const runtime = createServerRuntime({
      dataDir: tempDirs.make(),
      env: {},
      now: FIXED_NOW,
      agentStreamFn: createCaptureTurnStreamFn(captured),
    });
    try {
      const createRes = await runtime.app.request("/api/agent/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Skill Switch Test" }),
      });
      const sessionId = getNestedId(await readJsonRecord(createRes), "session");
      await runSkillSwitchTurns(runtime.app, sessionId);

      expect(captured).toHaveLength(4);
      expect(captured[0]).toMatchObject({ lastUserText: "Attack my first line." });
      expect(captured[0]?.prompt).toContain("xguru-hook-lab (/hook-lab)");
      expect(captured[1]).toMatchObject({ lastUserText: "Ask me about local-first software." });
      expect(captured[1]?.prompt).toContain("xguru-life-interviewer (/life-interviewer)");
      expect(captured[1]?.prompt).not.toContain(
        "Active Robot Skill Instructions: xguru-hook-lab (/hook-lab)",
      );
      expect(captured[2]?.prompt).toContain("xguru-life-interviewer (/life-interviewer)");
      expect(captured[3]?.prompt).toContain("xguru-v2-miner (/v2-miner)");
      const sessionRes = await runtime.app.request(`/api/agent/sessions/${sessionId}`);
      expect(await readJsonRecord(sessionRes)).toMatchObject({
        session: { activeSkillId: "xguru-v2-miner" },
      });
    } finally {
      runtime.close();
    }
  });
});

describe("Unconfigured AI provider SSE error", () => {
  it("emits ai_provider_not_configured SSE error when no provider is configured", async () => {
    const runtime = createServerRuntime({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    try {
      const createRes = await runtime.app.request("/api/agent/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const sessionId = getNestedId(await readJsonRecord(createRes), "session");
      const turnRes = await runtime.app.request(`/api/agent/sessions/${sessionId}/turns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Hello?" }),
      });
      expect(turnRes.status).toBe(200);
      expect(parseSseStreamText(await turnRes.text())[0]).toMatchObject({
        event: "error",
        data: { code: "ai_provider_not_configured" },
      });
    } finally {
      runtime.close();
    }
  });
});
