import { fireEvent, screen, waitFor } from "@testing-library/react";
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

function setupFailedFirstTurnMock() {
  const baseSpy = setupAskAgentFetchMock({ configured: true });
  const baseImpl = baseSpy.getMockImplementation();
  let sessionFetchCount = 0;
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (/\/api\/agent\/sessions\/[^/]+\/turns$/u.test(url) && method === "POST") {
      return Promise.resolve(
        jsonResponse({ error: "No AI provider configured in Settings." }, 400),
      );
    }
    if (url.endsWith("/api/agent/sessions/ag_live_1") && method === "GET") {
      sessionFetchCount += 1;
      return Promise.resolve(
        jsonResponse({
          session: {
            id: "ag_live_1",
            title: "New Ask Agent Session",
            createdAt: "2026-12-27T06:00:00.000Z",
            updatedAt: "2026-12-27T06:00:05.000Z",
            providerId: "anthropic",
            modelId: "claude-sonnet-4-5",
            thinkingLevel: "medium",
            activeSkillId: null,
            messageCount: 0,
            isRunning: false,
            messages: [],
          },
        }),
      );
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  return { getSessionFetchCount: () => sessionFetchCount };
}

function setupModelsStateMock(mode: "pending" | "error") {
  const capturedTurns: Record<string, unknown>[] = [];
  const createdSessions: Record<string, unknown>[] = [];
  const baseSpy = setupAskAgentFetchMock({ configured: true, capturedTurns });
  const baseImpl = baseSpy.getMockImplementation();
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/ai/models")) {
      if (mode === "pending") {
        return new Promise<Response>(() => {});
      }
      return Promise.resolve(jsonResponse({ error: "Models catalog unavailable" }, 500));
    }
    if (url.endsWith("/api/agent/sessions") && method === "POST") {
      createdSessions.push(parseJsonBody(init?.body));
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  return { capturedTurns, createdSessions };
}

function setupDeferredDeleteMock() {
  const deleteCalls: string[] = [];
  const baseSpy = setupAskAgentFetchMock({ configured: true });
  const baseImpl = baseSpy.getMockImplementation();
  let resolveDelete: ((res: Response) => void) | undefined;
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (/\/api\/agent\/sessions\/[^/]+$/u.test(url) && method === "DELETE") {
      deleteCalls.push(url);
      return new Promise<Response>((resolve) => {
        resolveDelete = resolve;
      });
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });
  return {
    deleteCalls,
    finishDelete: () => {
      resolveDelete?.(jsonResponse({ ok: true, id: "ag_existing" }));
    },
  };
}

async function verifyFailedFirstTurnPreservesErrorBox() {
  const { getSessionFetchCount } = setupFailedFirstTurnMock();
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  const input = await screen.findByTestId<HTMLTextAreaElement>("ask-agent-input");
  setFieldValue(input, "Check my first turn error handling");
  await waitFor(() => {
    expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(false);
  });
  fireEvent.click(screen.getByTestId("ask-agent-send-btn"));
  expect(await screen.findByText(/No AI provider configured in Settings/iu)).toBeTruthy();
  await waitFor(() => {
    expect(getSessionFetchCount()).toBeGreaterThanOrEqual(1);
  });
  expect(screen.getByText("Check my first turn error handling")).toBeTruthy();
  expect(screen.getByText(/No AI provider configured in Settings/iu)).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: /Connect AI Provider \(Subscription \/ API Key \/ Ollama\)/iu,
    }),
  ).toBeTruthy();
}

async function verifyComposerAndQuickActionsBlocked(mode: "pending" | "error") {
  const { capturedTurns, createdSessions } = setupModelsStateMock(mode);
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  expect(await screen.findByTestId("ch16-chip-attacking_hook")).toBeTruthy();
  if (mode === "error") {
    await screen.findByTestId("ask-agent-error-banner");
  }
  const input = screen.getByTestId<HTMLTextAreaElement>("ask-agent-input");
  setFieldValue(input, "Blocked prompt while models unavailable");
  expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(true);
  fireEvent.keyDown(input, { key: "Enter" });
  const form = input.closest("form");
  if (form !== null) fireEvent.submit(form);
  expect(createdSessions).toHaveLength(0);
  expect(capturedTurns).toHaveLength(0);

  fireEvent.click(screen.getByTestId("ch16-chip-attacking_hook"));
  expect(input.value).toBe("Attack my first line.");
  expect(createdSessions).toHaveLength(0);
  expect(capturedTurns).toHaveLength(0);
}

async function verifyDeleteSessionLoadingState() {
  const { deleteCalls, finishDelete } = setupDeferredDeleteMock();
  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  const switcher = await screen.findByTestId("agent-session-switcher");
  fireEvent.click(switcher);
  fireEvent.click(await screen.findByRole("option", { name: /Earlier Hook Session/iu }));
  expect(await screen.findByText("Old persisted answer")).toBeTruthy();

  const deleteBtn = screen.getByTestId<HTMLButtonElement>("agent-delete-session-btn");
  fireEvent.click(deleteBtn);
  expect(deleteCalls).toHaveLength(1);
  expect(deleteBtn.disabled).toBe(true);
  expect(deleteBtn.getAttribute("aria-busy")).toBe("true");
  expect(screen.getByTestId<HTMLButtonElement>("agent-new-chat-btn").disabled).toBe(true);
  fireEvent.click(deleteBtn);
  expect(deleteCalls).toHaveLength(1);

  finishDelete();
  expect(await screen.findByTestId("agent-transcript-empty")).toBeTruthy();
  expect(screen.queryByTestId("agent-delete-session-btn")).toBeNull();
}

async function verifyOmittedSkillIdClearsStaleSkill() {
  const capturedTurns: Record<string, unknown>[] = [];
  const createdSessions: Record<string, unknown>[] = [];
  const baseSpy = setupAskAgentFetchMock({ configured: true, capturedTurns });
  const baseImpl = baseSpy.getMockImplementation();
  baseSpy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    if (url.endsWith("/api/agent/sessions") && (init?.method ?? "GET") === "POST") {
      createdSessions.push(parseJsonBody(init?.body));
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });

  renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  fireEvent.click(await screen.findByRole("button", { name: /10 Robots/iu }));
  fireEvent.click(await screen.findByTestId("robot-skill-xguru-hook-lab"));
  expect(screen.getByText(/Robot active:/iu)).toBeTruthy();

  fireEvent.click(screen.getByTestId("quest-spotlight-ask-agent-btn"));
  await waitFor(() => {
    expect(capturedTurns).toHaveLength(1);
  });
  expect(createdSessions[0]?.["skillId"]).toBeUndefined();
  expect(capturedTurns[0]?.["skillId"]).toBeUndefined();
  expect(screen.queryByText(/Robot active:/iu)).toBeNull();
}

describe("Ask Agent Drawer PR #21 re-review regressions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("preserves user prompt and AssistantErrorBox after failed first turn sessionQuery resync", async () => {
    await verifyFailedFirstTurnPreservesErrorBox();
    expect(screen.getByText("Check my first turn error handling")).toBeTruthy();
  });

  it("blocks Composer send/Enter and stages Ch 16 Quick Actions while modelsQuery is pending", async () => {
    await verifyComposerAndQuickActionsBlocked("pending");
    expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(true);
  });

  it("blocks Composer send/Enter and stages Ch 16 Quick Actions when modelsQuery errors", async () => {
    await verifyComposerAndQuickActionsBlocked("error");
    expect(screen.getByTestId<HTMLButtonElement>("ask-agent-send-btn").disabled).toBe(true);
  });

  it("disables Delete and session controls with aria-busy while DELETE is in flight", async () => {
    await verifyDeleteSessionLoadingState();
    expect(screen.getByTestId("agent-transcript-empty")).toBeTruthy();
  });

  it("clears stale activeSkillId when askAgent() omits skillId", async () => {
    await verifyOmittedSkillIdClearsStaleSkill();
    expect(screen.queryByText(/Robot active:/iu)).toBeNull();
  });
});
