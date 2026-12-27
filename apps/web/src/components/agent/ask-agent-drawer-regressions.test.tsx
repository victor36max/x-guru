import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAgentUiBridgeStore } from "../../lib";
import { setupAskAgentFetchMock } from "../../test/ask-agent-mock";
import {
  extractUrl,
  jsonResponse,
  parseJsonBody,
  renderAppAtRoute,
  setFieldValue,
} from "../../test/test-helpers";

const agent = createAgent();

const HIGH_DEFAULT_MODEL = {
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

function wrapDeferredModelsMock(options: {
  readonly configured: boolean;
  readonly capturedTurns: Record<string, unknown>[];
  readonly createdSessions: Record<string, unknown>[];
}) {
  const baseSpy = setupAskAgentFetchMock({
    configured: options.configured,
    capturedTurns: options.capturedTurns,
  });
  const baseImpl = baseSpy.getMockImplementation();
  let resolveModels: ((res: Response) => void) | undefined;
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/ai/models")) {
      return new Promise<Response>((resolve) => {
        resolveModels = resolve;
      });
    }
    if (url.endsWith("/api/agent/sessions") && method === "POST") {
      options.createdSessions.push(parseJsonBody(init?.body));
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  return {
    resolveModels: (res: Response) => {
      resolveModels?.(res);
    },
  };
}

function createAbortableStreamMock() {
  const signals: AbortSignal[] = [];
  const abortCalls: string[] = [];
  const baseSpy = setupAskAgentFetchMock({ configured: true });
  const baseImpl = baseSpy.getMockImplementation();
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (/\/api\/agent\/sessions\/[^/]+\/turns$/u.test(url) && method === "POST") {
      if (init?.signal !== undefined && init.signal !== null) signals.push(init.signal);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener("abort", () => {
            controller.error(new DOMException("Aborted", "AbortError"));
          });
        },
      });
      return Promise.resolve(
        new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
      );
    }
    if (/\/api\/agent\/sessions\/[^/]+\/abort$/u.test(url) && method === "POST") {
      abortCalls.push(url);
      return Promise.resolve(jsonResponse({ sessionId: "ag_live_1", aborted: true }));
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  return { signals, abortCalls };
}

async function verifyColdOpenUnconfigured() {
  const capturedTurns: Record<string, unknown>[] = [];
  const createdSessions: Record<string, unknown>[] = [];
  const { resolveModels } = wrapDeferredModelsMock({
    configured: false,
    capturedTurns,
    createdSessions,
  });
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("quest-spotlight-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  expect(createdSessions).toHaveLength(0);
  resolveModels(
    jsonResponse({
      models: [],
      defaults: { providerId: null, modelId: null, thinkingLevel: "off" },
    }),
  );
  expect(await screen.findByTestId("ask-agent-unconfigured-provider")).toBeTruthy();
  await waitFor(() => {
    expect(screen.getByTestId<HTMLTextAreaElement>("ask-agent-input").value.length).toBeGreaterThan(
      10,
    );
  });
  expect(createdSessions).toHaveLength(0);
  expect(capturedTurns).toHaveLength(0);
}

async function verifyColdOpenConfiguredThinkingLevel() {
  const capturedTurns: Record<string, unknown>[] = [];
  const createdSessions: Record<string, unknown>[] = [];
  const { resolveModels } = wrapDeferredModelsMock({
    configured: true,
    capturedTurns,
    createdSessions,
  });
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("quest-spotlight-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  expect(createdSessions).toHaveLength(0);
  resolveModels(
    jsonResponse({
      models: [HIGH_DEFAULT_MODEL],
      defaults: { providerId: "anthropic", modelId: "claude-sonnet-4-5", thinkingLevel: "high" },
    }),
  );
  await waitFor(() => {
    expect(capturedTurns).toHaveLength(1);
  });
  expect(createdSessions[0]?.["thinkingLevel"]).toBe("high");
  expect(capturedTurns[0]?.["thinkingLevel"]).toBe("high");
}

async function verifyMidStreamAndUnmountAbort() {
  const { signals, abortCalls } = createAbortableStreamMock();
  const view = renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("quest-spotlight-ask-agent-btn"));
  await waitFor(() => {
    expect(signals).toHaveLength(1);
  });
  fireEvent.click(screen.getByTestId("audition-hud-ask-agent-btn"));
  await waitFor(() => {
    expect(signals).toHaveLength(2);
  });
  expect(signals[0]?.aborted).toBe(true);
  expect(abortCalls.length).toBeGreaterThanOrEqual(1);
  view.unmount();
  expect(signals[1]?.aborted).toBe(true);
}

async function verifyNewChatReselectAndModelOverrideReset() {
  setupAskAgentFetchMock({ configured: true });
  renderAppAtRoute("/studio");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  const switcher = await screen.findByTestId("agent-session-switcher");
  fireEvent.click(switcher);
  fireEvent.click(await screen.findByRole("option", { name: /Earlier Hook Session/iu }));
  expect(await screen.findByText("Old persisted answer")).toBeTruthy();
  await agent.act({
    steps: [{ ref: "Thinking Level", action: "setValue", args: ["High"] }],
  });
  expect(screen.getByTestId("thinking-level-trigger").textContent).toContain("High");
  fireEvent.click(screen.getByTestId("agent-new-chat-btn"));
  expect(await screen.findByTestId("agent-transcript-empty")).toBeTruthy();
  expect(screen.getByTestId("thinking-level-trigger").textContent).toContain("Medium");
  fireEvent.click(switcher);
  fireEvent.click(await screen.findByRole("option", { name: /Earlier Hook Session/iu }));
  expect(await screen.findByText("Old persisted answer")).toBeTruthy();
}

async function verifyQueryErrorSurfacesInBanner() {
  const baseSpy = setupAskAgentFetchMock({ configured: true });
  const baseImpl = baseSpy.getMockImplementation();
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    if (url.endsWith("/api/agent/sessions") && (init?.method ?? "GET") === "GET") {
      return Promise.resolve(jsonResponse({ error: "Sessions DB locked" }, 500));
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  const banner = await screen.findByTestId("ask-agent-error-banner");
  expect(banner.textContent).toContain("Could not load agent sessions");
  expect(banner.textContent).toContain("Sessions DB locked");
}

async function verifyEnterBlockedWhenUnconfigured() {
  const capturedTurns: Record<string, unknown>[] = [];
  setupAskAgentFetchMock({ configured: false, capturedTurns });
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  expect(await screen.findByTestId("ask-agent-unconfigured-provider")).toBeTruthy();
  const input = screen.getByTestId<HTMLTextAreaElement>("ask-agent-input");
  setFieldValue(input, "Do not send without provider");
  expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(true);
  fireEvent.keyDown(input, { key: "Enter" });
  const form = input.closest("form");
  if (form !== null) fireEvent.submit(form);
  expect(capturedTurns).toHaveLength(0);
  expect(input.value).toBe("Do not send without provider");
}

async function verifyRobotSkillToggleSemantics() {
  setupAskAgentFetchMock({ configured: true });
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  fireEvent.click(await screen.findByRole("button", { name: /10 Robots/iu }));
  const pill = await screen.findByTestId<HTMLButtonElement>("robot-skill-xguru-hook-lab");
  expect(pill.getAttribute("aria-pressed")).toBe("false");
  expect(pill.dataset["pressed"]).toBeUndefined();
  fireEvent.click(pill);
  expect(pill.getAttribute("aria-pressed")).toBe("true");
  expect(pill.dataset["pressed"]).toBe("");
  fireEvent.click(pill);
  expect(pill.getAttribute("aria-pressed")).toBe("false");
  expect(pill.dataset["pressed"]).toBeUndefined();
}

describe("Ask Agent Drawer cold-open, abort, and session regressions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("waits for modelsQuery before dispatching cold-open askAgent() with 0 providers", async () => {
    await verifyColdOpenUnconfigured();
    expect(screen.getByTestId("ask-agent-unconfigured-provider")).toBeTruthy();
  });

  it("waits for modelsQuery defaults so cold-open askAgent() preserves saved thinkingLevel", async () => {
    await verifyColdOpenConfiguredThinkingLevel();
    expect(screen.getByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("aborts in-flight stream on mid-stream workspace trigger and on unmount", async () => {
    await verifyMidStreamAndUnmountAbort();
    expect(screen.queryByTestId("ask-agent-drawer")).toBeNull();
  });

  it("restores transcript on New Chat -> re-select cached session and clears modelOverride", async () => {
    await verifyNewChatReselectAndModelOverrideReset();
    expect(screen.getByText("Old persisted answer")).toBeTruthy();
  });
});

describe("Ask Agent Drawer error, Enter guard, and Toggle regressions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("surfaces drawer query errors in DrawerErrorBanner", async () => {
    await verifyQueryErrorSurfacesInBanner();
    expect(screen.getByTestId("ask-agent-error-banner").getAttribute("role")).toBe("alert");
  });

  it("blocks Enter and form submit when zero providers are configured", async () => {
    await verifyEnterBlockedWhenUnconfigured();
    expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(true);
  });

  it("exposes aria-pressed and data-pressed on RobotSkillPill via @ui-sdk/react/toggle", async () => {
    await verifyRobotSkillToggleSemantics();
    expect(screen.getByTestId("robot-skill-xguru-hook-lab").getAttribute("aria-pressed")).toBe(
      "false",
    );
  });
});
