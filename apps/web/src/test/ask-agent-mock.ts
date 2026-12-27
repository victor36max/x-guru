import { vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";
import { makeSamplePost } from "./vault-lab-fixtures";

export const MOCK_AGENT_SKILLS = [
  {
    id: "xguru-hook-lab",
    slashCommand: "/hook-lab",
    name: "xguru-hook-lab",
    description: "Attack Line 1 hooks with Ch 8 rules.",
  },
  {
    id: "xguru-life-interviewer",
    slashCommand: "/life-interviewer",
    name: "xguru-life-interviewer",
    description: "Run Ch 6 anti-sycophancy interviews.",
  },
];

export const MOCK_AGENT_QUICK_ACTIONS = [
  {
    id: "attacking_hook",
    label: "Attacking Your Hook",
    description: "10 blunt reasons a stranger scrolls past Line 1.",
    skillId: "xguru-hook-lab",
    starterPrompt: "Attack my first line.",
  },
  {
    id: "reading_numbers",
    label: "Reading Your Numbers",
    description: "Compare top posts vs bottom posts.",
    skillId: "xguru-batch-coach",
    starterPrompt: "Analyze my Batch-of-30 numbers.",
  },
];

const MOCK_MODEL = {
  id: "claude-sonnet-4-5",
  name: "Claude Sonnet 4.5",
  provider: "anthropic",
  api: "anthropic-messages",
  reasoning: true,
  input: ["text"],
  contextWindow: 200_000,
  maxTokens: 8192,
  supportedThinkingLevels: ["off", "low", "medium", "high"],
  isCustom: false,
};

interface MockSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  providerId: string | null;
  modelId: string | null;
  thinkingLevel: string;
  activeSkillId: string | null;
  messageCount: number;
  isRunning: boolean;
  messages: unknown[];
}

function buildMockAgentSseStream(stagedText: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const uiCommand = {
    commandId: "uic_stage_from_drawer",
    action: "stage_studio",
    payload: { target: "composer", content: stagedText },
    sessionId: "ag_live_1",
    issuedAt: "2026-12-27T06:00:00.000Z",
    replayLabel: "Open in Studio",
  };
  const frames = [
    'event: turn_start\ndata: {"sessionId":"ag_live_1"}\n\n',
    'event: thinking_delta\ndata: {"sessionId":"ag_live_1","delta":"Evaluating Line 1 against Ch 8."}\n\n',
    'event: tool_execution_start\ndata: {"sessionId":"ag_live_1","toolCallId":"tc-stage","toolName":"xguru_ui_stage_studio","args":{"target":"composer"}}\n\n',
    `event: tool_execution_end\ndata: ${JSON.stringify({
      sessionId: "ag_live_1",
      toolCallId: "tc-stage",
      toolName: "xguru_ui_stage_studio",
      result: { summary: "Staged editable draft in Studio.", uiCommand },
      isError: false,
      durationMs: 28,
    })}\n\n`,
    'event: text_delta\ndata: {"sessionId":"ag_live_1","delta":"I staged a sharper stranger-first hook in Studio for your review."}\n\n',
    'event: turn_end\ndata: {"sessionId":"ag_live_1"}\n\n',
  ];
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame));
      controller.close();
    },
  });
}

interface AgentRouteCtx {
  readonly sessions: MockSession[];
  readonly defaults: { providerId: string | null; modelId: string | null; thinkingLevel: string };
  readonly stagedText: string;
  readonly capturedTurns?: Record<string, unknown>[];
}

function createMockSession(body: Record<string, unknown>, ctx: AgentRouteCtx): MockSession {
  const created: MockSession = {
    id: "ag_live_1",
    title: typeof body["title"] === "string" ? body["title"] : "New Ask Agent Session",
    createdAt: "2026-12-27T06:00:00.000Z",
    updatedAt: "2026-12-27T06:00:00.000Z",
    providerId: ctx.defaults.providerId,
    modelId: ctx.defaults.modelId,
    thinkingLevel: ctx.defaults.thinkingLevel,
    activeSkillId: typeof body["skillId"] === "string" ? body["skillId"] : null,
    messageCount: 0,
    isRunning: false,
    messages: [],
  };
  ctx.sessions.unshift(created);
  return created;
}

function appendMockTurnMessages(sessions: MockSession[], prompt: string, stagedText: string): void {
  const target = sessions[0];
  if (target === undefined) return;
  const uiCommand = {
    commandId: "uic_stage_from_drawer",
    action: "stage_studio",
    payload: { target: "composer", content: stagedText },
    sessionId: target.id,
    issuedAt: "2026-12-27T06:00:00.000Z",
    replayLabel: "Open in Studio",
  };
  target.messages.push(
    { role: "user", content: prompt },
    {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "Evaluating Line 1 against Ch 8." },
        {
          type: "toolCall",
          id: "tc-stage",
          name: "xguru_ui_stage_studio",
          arguments: { target: "composer" },
        },
        { type: "text", text: "I staged a sharper stranger-first hook in Studio for your review." },
      ],
    },
    {
      role: "toolResult",
      toolCallId: "tc-stage",
      toolName: "xguru_ui_stage_studio",
      details: { summary: "Staged editable draft in Studio.", uiCommand },
      isError: false,
    },
  );
  target.messageCount = target.messages.length;
  target.updatedAt = new Date().toISOString();
}

function handleAgentRoutes(
  url: string,
  method: string,
  body: Record<string, unknown>,
  ctx: AgentRouteCtx,
): Response | null {
  if (url.includes("/api/agent/skills")) {
    return jsonResponse({ skills: MOCK_AGENT_SKILLS, quickActions: MOCK_AGENT_QUICK_ACTIONS });
  }
  if (url.endsWith("/api/agent/sessions") && method === "GET") {
    return jsonResponse({ sessions: ctx.sessions });
  }
  if (url.endsWith("/api/agent/sessions") && method === "POST") {
    return jsonResponse({ session: createMockSession(body, ctx) }, 201);
  }
  if (/\/api\/agent\/sessions\/[^/]+\/turns$/u.test(url) && method === "POST") {
    ctx.capturedTurns?.push(body);
    appendMockTurnMessages(
      ctx.sessions,
      typeof body["message"] === "string" ? body["message"] : "",
      ctx.stagedText,
    );
    return new Response(buildMockAgentSseStream(ctx.stagedText), {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  }
  if (/\/api\/agent\/sessions\/[^/]+\/abort$/u.test(url) && method === "POST") {
    return jsonResponse({ sessionId: "ag_live_1", aborted: true });
  }
  if (/\/api\/agent\/sessions\/[^/]+\/model$/u.test(url) && method === "PATCH") {
    return jsonResponse({ session: ctx.sessions[0] });
  }
  const single = /\/api\/agent\/sessions\/([^/]+)$/u.exec(url);
  if (single === null) return null;
  const id = single[1] ?? "";
  return method === "DELETE"
    ? jsonResponse({ ok: true, id })
    : jsonResponse({ session: ctx.sessions.find((s) => s.id === id) ?? ctx.sessions[0] });
}

function handleAiAndAppFallback(
  url: string,
  configured: boolean,
  defaults: { providerId: string | null; modelId: string | null; thinkingLevel: string },
): Response {
  if (url.includes("/api/ai/models")) {
    return jsonResponse({ models: configured ? [MOCK_MODEL] : [], defaults });
  }
  if (url.includes("/api/ai/providers")) {
    const providers = configured
      ? [
          {
            id: "anthropic",
            name: "Anthropic",
            source: "builtin",
            baseUrl: null,
            supportsOAuth: true,
            supportsApiKey: true,
            oauthLabel: "Claude Pro/Max",
            isSubscription: true,
            connected: true,
            authKind: "oauth",
            authSource: "auth.json",
            expiresAt: null,
            modelCount: 1,
            isCustom: false,
          },
        ]
      : [];
    return jsonResponse({ providers, defaults });
  }
  if (url.includes("/api/ai/import-pi/preview")) {
    return jsonResponse({ available: false, credentials: [], customProviders: [] });
  }
  if (url.includes("/api/profile")) return jsonResponse(makeProfileResponse());
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus());
  if (url.includes("/api/posts")) return jsonResponse({ posts: [makeSamplePost()] });
  if (url.includes("/api/studio/starters")) return jsonResponse({ starters: [] });
  if (url.includes("/api/vault/stories")) return jsonResponse({ stories: [] });
  if (url.includes("/api/vault/intros")) return jsonResponse({ pinned: null, versions: [] });
  if (url.includes("/api/today")) return jsonResponse(makeTodayResponse());
  return jsonResponse(makeLiveSnapshot());
}

export function setupAskAgentFetchMock(options: {
  readonly configured: boolean;
  readonly stagedText?: string;
  readonly capturedTurns?: Record<string, unknown>[];
}) {
  const stagedText =
    options.stagedText ??
    "Your SQLite WAL file hits 12GB when one read cursor stays open overnight.";
  const defaults = options.configured
    ? { providerId: "anthropic", modelId: "claude-sonnet-4-5", thinkingLevel: "medium" }
    : { providerId: null, modelId: null, thinkingLevel: "off" };
  const sessions: MockSession[] = [
    {
      id: "ag_existing",
      title: "Earlier Hook Session",
      createdAt: "2026-12-27T05:00:00.000Z",
      updatedAt: "2026-12-27T05:05:00.000Z",
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
      thinkingLevel: "medium",
      activeSkillId: "xguru-hook-lab",
      messageCount: 2,
      isRunning: false,
      messages: [
        { role: "user", content: "Old question" },
        { role: "assistant", content: [{ type: "text", text: "Old persisted answer" }] },
      ],
    },
  ];
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const body = parseJsonBody(init?.body);
    const hit = handleAgentRoutes(url, method, body, {
      sessions,
      defaults,
      stagedText,
      capturedTurns: options.capturedTurns,
    });
    return Promise.resolve(hit ?? handleAiAndAppFallback(url, options.configured, defaults));
  });
}
