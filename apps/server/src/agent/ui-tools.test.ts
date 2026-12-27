import { afterEach, describe, expect, it } from "vitest";
import { createServerContext } from "../context.js";
import { type ServerSseEvent, isValidUiCommandEnvelope } from "../events-bus.js";
import { evaluateAgentBeforeToolCall } from "./policy.js";
import {
  FIXED_NOW,
  createTempDirTracker,
  execTool,
  makeFakeBeforeToolCtx,
} from "./test-fixtures.js";
import { createUiAgentTools } from "./ui-tools.js";

const tempDirs = createTempDirTracker("xguru-ui-tools-");

afterEach(() => {
  tempDirs.cleanup();
});

async function assertStudioAndNavTools(tools: ReturnType<typeof createUiAgentTools>) {
  const nav = await execTool(tools, "xguru_ui_navigate", { route: "/studio", tab: "hooks" });
  expect(nav.isError).toBe(false);
  expect(nav.parsed["uiCommand"]).toMatchObject({
    action: "navigate",
    payload: { route: "/studio", tab: "hooks" },
    sessionId: "ag_ui_unit",
    replayLabel: "Open Studio (hooks)",
  });
  const stageComposer = await execTool(tools, "xguru_ui_stage_studio", {
    target: "composer",
    content: "Line 1 stops the scroll.",
    title: "Hook Test",
  });
  expect(stageComposer.isError).toBe(false);
  expect(stageComposer.parsed["uiCommand"]).toMatchObject({
    action: "stage_studio",
    payload: { target: "composer", content: "Line 1 stops the scroll.", title: "Hook Test" },
    replayLabel: "Open in Studio",
  });
  const extraStages = await Promise.all([
    execTool(tools, "xguru_ui_stage_studio", {
      target: "intro",
      lines: ["I'm 31.", "Solo builder.", "Shipped 4 tools.", "Meet engineers."],
    }),
    execTool(tools, "xguru_ui_stage_studio", { target: "hooks", lines: ["H1", "H2", "H3"] }),
    execTool(tools, "xguru_ui_stage_studio", {
      target: "starter",
      starterId: "starter-1",
      content: "Filled starter",
    }),
    execTool(tools, "xguru_ui_stage_studio", {
      target: "chart",
      chartAssetId: "quadrant",
      title: "Speed vs Complexity",
    }),
  ]);
  expect(extraStages.every((res) => !res.isError)).toBe(true);
}

async function assertPanelFocusContextAndNotify(tools: ReturnType<typeof createUiAgentTools>) {
  const openPanel = await execTool(tools, "xguru_ui_open_panel", {
    panel: "publish_gate",
    postId: "post-123",
  });
  expect(openPanel.isError).toBe(false);
  expect(openPanel.parsed["uiCommand"]).toMatchObject({
    action: "open_panel",
    payload: { panel: "publish_gate", postId: "post-123" },
    replayLabel: "Open Publish Gate",
  });
  const focusItem = await execTool(tools, "xguru_ui_focus_item", { kind: "story", id: "st-42" });
  expect(focusItem.isError).toBe(false);
  expect(focusItem.parsed["uiCommand"]).toMatchObject({
    action: "focus_item",
    payload: { kind: "story", id: "st-42" },
    replayLabel: "Jump to Story",
  });
  expect(
    (await execTool(tools, "xguru_ui_set_context", { mode: "calibration_step", value: 3 })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_ui_set_context", { mode: "quest_day", value: "14" })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_ui_set_context", { mode: "studio_mode", value: "v2_studio" }))
      .isError,
  ).toBe(false);
  expect(
    (
      await execTool(tools, "xguru_ui_notify", {
        tone: "info",
        title: "Ready for V2",
        detail: "Crossed 5x.",
        action: { label: "Open Studio", route: "/studio" },
      })
    ).isError,
  ).toBe(false);
  expect(
    (
      await execTool(tools, "xguru_ui_notify", {
        tone: "warning",
        title: "Copy first comment",
        action: { label: "Copy Reply", copyText: "US is ok )" },
      })
    ).isError,
  ).toBe(false);
}

async function assertInvalidUiToolInputs(tools: ReturnType<typeof createUiAgentTools>) {
  const badCalls: readonly [string, Record<string, unknown>][] = [
    ["xguru_ui_navigate", { route: "/admin" }],
    ["xguru_ui_navigate", { route: "/", tab: "invalid" }],
    ["xguru_ui_navigate", { route: "/studio", tab: "nope" }],
    ["xguru_ui_stage_studio", { target: "composer", content: "   " }],
    ["xguru_ui_stage_studio", { target: "intro", lines: ["1", "2", "3", "4", "5"] }],
    ["xguru_ui_stage_studio", { target: "starter" }],
    ["xguru_ui_stage_studio", { target: "chart" }],
    ["xguru_ui_focus_item", { kind: "story", id: "   " }],
    ["xguru_ui_set_context", { mode: "calibration_step", value: 9 }],
    ["xguru_ui_set_context", { mode: "quest_day", value: 31 }],
    ["xguru_ui_set_context", { mode: "studio_mode", value: "unknown" }],
    ["xguru_ui_notify", { tone: "info", title: "   " }],
    ["xguru_ui_notify", { tone: "info", title: "Bad", action: { label: "Broken" } }],
    [
      "xguru_ui_notify",
      { tone: "info", title: "Both", action: { label: "Both", route: "/studio", copyText: "x" } },
    ],
  ];
  const results = await Promise.all(badCalls.map(([name, args]) => execTool(tools, name, args)));
  expect(results.every((res) => res.isError)).toBe(true);
}

describe("ServerEventBus ui.command validation", () => {
  it("validates ui.command envelopes and preserves existing SSE channels", () => {
    const ctx = createServerContext({
      dataDir: tempDirs.make(),
      env: {},
      now: FIXED_NOW,
      ssePollIntervalMs: 0,
    });
    try {
      expect(isValidUiCommandEnvelope(null)).toBe(false);
      expect(isValidUiCommandEnvelope({ commandId: "", action: "navigate" })).toBe(false);
      expect(() =>
        ctx.eventBus.publishUiCommand({
          commandId: "",
          action: "navigate",
          payload: {},
          sessionId: null,
          issuedAt: "not-a-date",
        }),
      ).toThrow(/Invalid ui\.command envelope/u);

      const seen: ServerSseEvent[] = [];
      const unsub = ctx.eventBus.subscribe((evt) => {
        seen.push(evt);
      });
      ctx.eventBus.publishUiCommand({
        commandId: "uic_valid_1",
        action: "navigate",
        payload: { route: "/studio" },
        sessionId: "ag_test",
        issuedAt: "2026-12-26T12:00:00.000Z",
      });
      ctx.eventBus.publish("db.changed", { entity: "posts", action: "create" });
      unsub();
      expect(seen.map((e) => e.event)).toEqual(["ui.command", "db.changed"]);
    } finally {
      ctx.close();
    }
  });
});

describe("6 xguru_ui_* tools emission & strict HITL", () => {
  it("emits all 6 UI tools with replay metadata and zero auto-publish", async () => {
    const ctx = createServerContext({
      dataDir: tempDirs.make(),
      env: {},
      now: FIXED_NOW,
      ssePollIntervalMs: 0,
    });
    try {
      const tools = createUiAgentTools({ ctx, sessionId: "ag_ui_unit" });
      const events: ServerSseEvent[] = [];
      const unsub = ctx.eventBus.subscribe((evt) => {
        events.push(evt);
      });
      await assertStudioAndNavTools(tools);
      await assertPanelFocusContextAndNotify(tools);
      unsub();
      expect(events).toHaveLength(13);
      expect(events.every((e) => e.event === "ui.command")).toBe(true);
      expect(ctx.getDb().repos.posts.listPosts()).toHaveLength(0);
    } finally {
      ctx.close();
    }
  });
});

describe("6 xguru_ui_* tools invalid schemas & beforeToolCall policy", () => {
  it("rejects invalid arguments and blocks HITL violations in beforeToolCall policy", async () => {
    const dataDir = tempDirs.make();
    const ctx = createServerContext({ dataDir, env: {}, now: FIXED_NOW, ssePollIntervalMs: 0 });
    try {
      await assertInvalidUiToolInputs(createUiAgentTools({ ctx, sessionId: null }));
      expect(
        evaluateAgentBeforeToolCall(
          makeFakeBeforeToolCtx("xguru_ui_stage_studio", {
            target: "composer",
            content: "Hello",
            autoPublish: true,
          }),
          () => dataDir,
        ),
      ).toMatchObject({ block: true });
      expect(
        evaluateAgentBeforeToolCall(
          makeFakeBeforeToolCtx("xguru_ui_stage_studio", { target: "publish" }),
          () => dataDir,
        ),
      ).toMatchObject({ block: true });
      expect(
        evaluateAgentBeforeToolCall(
          makeFakeBeforeToolCtx("xguru_ui_stage_studio", { target: "composer", content: "Draft" }),
          () => dataDir,
        ),
      ).toBeUndefined();
    } finally {
      ctx.close();
    }
  });
});
