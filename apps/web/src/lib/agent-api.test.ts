import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../test/test-helpers";
import {
  abortAgentSession,
  createAgentSession,
  deleteAgentSession,
  fetchAgentSession,
  fetchAgentSessions,
  fetchAgentSkills,
  parseSseFrameBlock,
  patchAgentSessionModel,
  streamAgentTurn,
} from "./agent-api";
import {
  type AgentTurnSseEvent,
  extractUiCommandFromToolResult,
  formatToolResultText,
  parseSessionMessagesToTranscript,
} from "./agent-types";

async function runCrudRoundTrip() {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const session = {
    id: "ag_1",
    title: "Test",
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    providerId: "anthropic",
    modelId: "claude-sonnet-4-5",
    thinkingLevel: "medium" as const,
    activeSkillId: null,
    messages: [],
  };
  fetchSpy.mockResolvedValueOnce(jsonResponse({ skills: [], quickActions: [] }));
  await expect(fetchAgentSkills()).resolves.toStrictEqual({ skills: [], quickActions: [] });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ sessions: [] }));
  await expect(fetchAgentSessions()).resolves.toStrictEqual({ sessions: [] });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ session }, 201));
  await expect(createAgentSession({ title: "Test" })).resolves.toMatchObject({
    session: { id: "ag_1" },
  });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ session }));
  await expect(fetchAgentSession("ag_1")).resolves.toMatchObject({ session: { id: "ag_1" } });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ session }));
  await expect(
    patchAgentSessionModel("ag_1", {
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
      thinkingLevel: "high",
    }),
  ).resolves.toMatchObject({ session: { id: "ag_1" } });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ sessionId: "ag_1", aborted: true }));
  await expect(abortAgentSession("ag_1")).resolves.toStrictEqual({
    sessionId: "ag_1",
    aborted: true,
  });
  fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: true, id: "ag_1" }));
  await expect(deleteAgentSession("ag_1")).resolves.toStrictEqual({ ok: true, id: "ag_1" });
}

function buildMultiChunkSseResponse(): Response {
  const encoder = new TextEncoder();
  const chunks = [
    'event: turn_start\ndata: {"sessionId":"ag_1"}\n\nevent: think',
    'ing_delta\ndata: {"sessionId":"ag_1","delta":"Checking hook"}\n\n',
    'event: tool_execution_start\ndata: {"sessionId":"ag_1","toolCallId":"tc1","toolName":"xguru_status","args":{}}\n\n',
    'event: tool_execution_update\ndata: {"sessionId":"ag_1","toolCallId":"tc1","toolName":"xguru_status","partialResult":"working"}\n\n',
    'event: tool_execution_end\ndata: {"sessionId":"ag_1","toolCallId":"tc1","toolName":"xguru_status","result":{"summary":"ok"},"isError":false,"durationMs":12}\n\n',
    'event: text_delta\ndata: {"sessionId":"ag_1","delta":"Sharp hook!"}\n\n',
    'event: turn_end\ndata: {"sessionId":"ag_1"}\n\n',
  ];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

async function verifySseChunkStreaming() {
  expect(parseSseFrameBlock("event: unknown\ndata: {}")).toBeNull();
  expect(parseSseFrameBlock("event: text_delta\ndata: not-json")).toBeNull();
  expect(parseSseFrameBlock("event: text_delta\ndata: [1,2]")).toBeNull();
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(buildMultiChunkSseResponse());
  const received: AgentTurnSseEvent[] = [];
  await streamAgentTurn(
    "ag_1",
    { message: "Check my hook" },
    {
      onEvent: (e) => {
        received.push(e);
      },
    },
  );
  return received.map((e) => e.event);
}

describe("agent-api CRUD & SSE streaming", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls skills, session CRUD, model patch, and abort endpoints", async () => {
    await runCrudRoundTrip();
    expect(true).toBe(true);
  });

  it("parses SSE frames and streams chunks across ReadableStream boundaries", async () => {
    const events = await verifySseChunkStreaming();
    expect(events).toStrictEqual([
      "turn_start",
      "thinking_delta",
      "tool_execution_start",
      "tool_execution_update",
      "tool_execution_end",
      "text_delta",
      "turn_end",
    ]);
  });

  it("handles error SSE events and rejects non-OK responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response('event: error\ndata: {"message":"Provider missing"}\n\n', {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
    const events: AgentTurnSseEvent[] = [];
    await streamAgentTurn(
      "ag_1",
      { message: "Hi" },
      {
        onEvent: (e) => {
          events.push(e);
        },
      },
    );
    expect(events[0]).toMatchObject({ event: "error", data: { message: "Provider missing" } });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({ error: "Session busy" }, 409),
    );
    await expect(streamAgentTurn("ag_1", { message: "Hi" }, { onEvent: () => {} })).rejects.toThrow(
      "Session busy",
    );
  });
});

describe("agent-types transcript & uiCommand parsing", () => {
  it("parses persisted Pi messages with thinking, tool calls, tool results, and uiCommand replay metadata", () => {
    const uiCommand = {
      commandId: "uic_123",
      action: "stage_studio",
      payload: { target: "composer", content: "Staged copy" },
      sessionId: "ag_1",
      issuedAt: "2026-12-27T00:00:00.000Z",
      replayLabel: "Open in Studio",
    };
    const transcript = parseSessionMessagesToTranscript([
      { role: "user", content: "Stage a draft" },
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "Drafting hook" },
          {
            type: "toolCall",
            id: "call-1",
            name: "xguru_ui_stage_studio",
            arguments: { target: "composer", content: "Staged copy" },
          },
          { type: "text", text: "Done staging." },
        ],
      },
      {
        role: "toolResult",
        toolCallId: "call-1",
        content: [{ type: "text", text: JSON.stringify({ ok: true, uiCommand }) }],
        isError: false,
      },
    ]);

    expect(transcript).toHaveLength(2);
    expect(transcript[0]).toMatchObject({ role: "user", text: "Stage a draft" });
    expect(transcript[1]).toMatchObject({
      role: "assistant",
      thinking: "Drafting hook",
      text: "Done staging.",
    });
    expect(transcript[1]?.toolCalls[0]?.uiCommand?.replayLabel).toBe("Open in Studio");
    expect(extractUiCommandFromToolResult({ details: { uiCommand } })?.commandId).toBe("uic_123");
    expect(formatToolResultText({ summary: "ok" })).toBe("ok");
    expect(formatToolResultText(null)).toBe("");
  });
});
