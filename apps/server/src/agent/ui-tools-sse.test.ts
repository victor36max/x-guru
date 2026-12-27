import type { StreamFn } from "@earendil-works/pi-agent-core";
import {
  type Api,
  type AssistantMessage,
  type Model,
  type ToolCall,
  createAssistantMessageEventStream,
} from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import type { ServerSseEvent } from "../events-bus.js";
import {
  EMPTY_USAGE,
  FIXED_NOW,
  asRecord,
  createTempDirTracker,
  getNestedId,
  parseSseStreamText,
  readJsonRecord,
} from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-ui-sse-");

afterEach(() => {
  tempDirs.cleanup();
});

const MOCK_UI_CALLS: readonly ToolCall[] = [
  {
    type: "toolCall" as const,
    id: "tc-nav",
    name: "xguru_ui_navigate",
    arguments: { route: "/studio", tab: "composer" },
  },
  {
    type: "toolCall" as const,
    id: "tc-stage",
    name: "xguru_ui_stage_studio",
    arguments: {
      target: "composer",
      content: "Your $5 VPS can replace a $200 cloud database cluster.",
      title: "VPS Draft",
    },
  },
  {
    type: "toolCall" as const,
    id: "tc-gate",
    name: "xguru_ui_open_panel",
    arguments: { panel: "publish_gate" },
  },
  {
    type: "toolCall" as const,
    id: "tc-notify",
    name: "xguru_ui_notify",
    arguments: {
      tone: "success",
      title: "Draft staged in Studio",
      detail: "Review the 5 checks and click publish when ready.",
      action: { label: "Open Studio", route: "/studio" },
    },
  },
];

function pushUiToolTurn(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  model: Model<Api>,
) {
  const msg: AssistantMessage = {
    role: "assistant",
    content: [...MOCK_UI_CALLS],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: EMPTY_USAGE,
    stopReason: "toolUse",
    timestamp: Date.now(),
  };
  stream.push({ type: "start", partial: msg });
  for (let i = 0; i < MOCK_UI_CALLS.length; i += 1) {
    const call = MOCK_UI_CALLS[i]!;
    stream.push({ type: "toolcall_start", contentIndex: i, partial: msg });
    stream.push({ type: "toolcall_end", contentIndex: i, toolCall: call, partial: msg });
  }
  stream.push({ type: "done", reason: "toolUse", message: msg });
}

function pushUiDoneTurn(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  model: Model<Api>,
) {
  const text = "Staged your editable draft in Studio and opened the 5-Check Publish Gate.";
  const doneMsg: AssistantMessage = {
    role: "assistant",
    content: [{ type: "text", text }],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: EMPTY_USAGE,
    stopReason: "stop",
    timestamp: Date.now(),
  };
  stream.push({ type: "start", partial: doneMsg });
  stream.push({ type: "text_start", contentIndex: 0, partial: doneMsg });
  stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial: doneMsg });
  stream.push({ type: "text_end", contentIndex: 0, content: text, partial: doneMsg });
  stream.push({ type: "done", reason: "stop", message: doneMsg });
}

function createUiSequenceFakeStreamFn(): StreamFn {
  let turn = 0;
  return (model) => {
    const stream = createAssistantMessageEventStream();
    turn += 1;
    const isFirst = turn === 1;
    queueMicrotask(() => {
      if (isFirst) {
        pushUiToolTurn(stream, model);
      } else {
        pushUiDoneTurn(stream, model);
      }
    });
    return stream;
  };
}

async function runMockUiAgentTurn(runtime: ReturnType<typeof createServerRuntime>) {
  const allEvents: ServerSseEvent[] = [];
  const unsub = runtime.ctx.eventBus.subscribe((evt) => {
    allEvents.push(evt);
  });
  const createRes = await runtime.app.request("/api/agent/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "UI Bridge Turn" }),
  });
  const sessionId = getNestedId(await readJsonRecord(createRes), "session");
  const turnRes = await runtime.app.request(`/api/agent/sessions/${sessionId}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Stage a draft in Studio and open the publish gate." }),
  });
  const sseEvents = parseSseStreamText(await turnRes.text());
  unsub();
  return {
    sessionId,
    status: turnRes.status,
    sseEvents,
    uiEvents: allEvents.filter((e) => e.event === "ui.command"),
  };
}

describe("Mock agent turn -> ServerEventBus ui.command SSE & replay persistence", () => {
  it("streams ui.command events with sessionId and persists replay metadata in session", async () => {
    const runtime = createServerRuntime({
      dataDir: tempDirs.make(),
      env: {},
      now: FIXED_NOW,
      ssePollIntervalMs: 0,
      agentStreamFn: createUiSequenceFakeStreamFn(),
    });
    try {
      const { sessionId, status, sseEvents, uiEvents } = await runMockUiAgentTurn(runtime);
      expect(status).toBe(200);
      expect(uiEvents.map((e) => e.data["action"])).toEqual([
        "navigate",
        "stage_studio",
        "open_panel",
        "notify",
      ]);
      expect(uiEvents.every((e) => e.data["sessionId"] === sessionId)).toBe(true);

      const toolEnds = sseEvents.filter((e) => e.event === "tool_execution_end");
      expect(toolEnds).toHaveLength(4);
      for (const endEvt of toolEnds) {
        const details = asRecord(asRecord(endEvt.data["result"])["details"]);
        const uiCommand = asRecord(details["uiCommand"]);
        expect(uiCommand["sessionId"]).toBe(sessionId);
        expect(String(uiCommand["commandId"])).toMatch(/^uic_/u);
      }

      const reloaded = runtime.ctx.getAgent().getSession(sessionId);
      expect(reloaded).not.toBeNull();
      const persistedResults = reloaded!.messages.filter((m) => m.role === "toolResult");
      expect(persistedResults).toHaveLength(4);
      expect(runtime.ctx.getDb().repos.posts.listPosts()).toHaveLength(0);
    } finally {
      runtime.close();
    }
  });
});
