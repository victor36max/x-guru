import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAppAtRoute } from "../test/test-helpers";
import {
  type AgentUiCommandEnvelope,
  dispatchAgentUiCommand,
  getAgentUiBridgeSnapshot,
  parseAgentUiCommandEnvelope,
  pollForDomElementAndBeacon,
  replayAgentUiCommand,
  resetAgentUiBridgeStore,
} from "./agent-ui-bridge";
import {
  MockBridgeEventSource,
  makeUiEnvelope,
  mockWorkspaceFetch,
  readTextareaValue,
} from "./agent-ui-bridge-test-fixtures";

function assertMalformedEnvelopes() {
  const badInputs: readonly unknown[] = [
    null,
    { commandId: "c1", action: "bad", payload: {} },
    makeUiEnvelope("c-bad-route", "navigate", { route: "/nope" }),
    makeUiEnvelope("c-bad-stage", "stage_studio", { target: "invalid" }),
    makeUiEnvelope("c-bad-panel", "open_panel", { panel: "bad" }),
    makeUiEnvelope("c-bad-focus", "focus_item", { kind: "story", id: "" }),
    makeUiEnvelope("c-bad-ctx", "set_context", { mode: "quest_day", value: null }),
    makeUiEnvelope("c-bad-notify", "notify", { tone: "info", title: "" }),
  ];
  expect(badInputs.every((item) => parseAgentUiCommandEnvelope(item) === null)).toBe(true);
}

describe("parseAgentUiCommandEnvelope & deduplication", () => {
  beforeEach(() => {
    resetAgentUiBridgeStore();
  });

  afterEach(() => {
    resetAgentUiBridgeStore();
  });

  it("parses valid commands and rejects malformed payloads", () => {
    assertMalformedEnvelopes();
    expect(
      parseAgentUiCommandEnvelope(
        makeUiEnvelope("c-ok", "navigate", { route: "/studio", tab: "composer" }),
      ),
    ).toMatchObject({
      commandId: "c-ok",
      action: "navigate",
      payload: { route: "/studio", tab: "composer" },
    });
  });

  it("deduplicates live SSE commands by commandId while replayAgentUiCommand bypasses dedupe", () => {
    const cmd = makeUiEnvelope("uic-dedupe-1", "navigate", { route: "/studio" });
    expect(dispatchAgentUiCommand(cmd)).toBe(true);
    expect(dispatchAgentUiCommand(cmd)).toBe(false);
    expect(replayAgentUiCommand(cmd)).toBe(true);
  });

  it("polls for delayed cold-load DOM targets before firing Midnight Transit beacon", async () => {
    const holder: { el: HTMLDivElement | null } = { el: null };
    const onSettled = vi.fn<() => void>();
    const cancel = pollForDomElementAndBeacon("quest_day:15", () => holder.el, onSettled);
    expect(onSettled).not.toHaveBeenCalled();

    setTimeout(() => {
      holder.el = document.createElement("div");
      document.body.append(holder.el);
    }, 80);

    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledTimes(1);
    });
    expect(holder.el?.dataset.agentFocused).toBe("true");
    expect(getAgentUiBridgeSnapshot().activeBeaconKey).toBe("quest_day:15");
    cancel();
    holder.el?.remove();
  });
});

function emitSseCommand(source: MockBridgeEventSource | undefined, cmd: AgentUiCommandEnvelope) {
  act(() => {
    source?.emit("ui.command", new MessageEvent("ui.command", { data: JSON.stringify(cmd) }));
  });
}

async function runLiveStudioFlow() {
  const { router } = renderAppAtRoute("/");
  expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeTruthy();
  expect(screen.getByTestId("agent-ui-toast-region")).toBeTruthy();
  expect(document.querySelector("[data-ui-sdk-announcer]")).toBeTruthy();
  const source = MockBridgeEventSource.instances[0];
  expect(source?.url).toBe("/api/events/stream");

  emitSseCommand(
    source,
    makeUiEnvelope("uic-1", "navigate", { route: "/studio", tab: "composer" }),
  );
  emitSseCommand(
    source,
    makeUiEnvelope("uic-2", "stage_studio", {
      target: "composer",
      content: "Line 1: Your $5 VPS handles 10,000 SQLite writes/sec.",
      title: "VPS Post",
    }),
  );
  emitSseCommand(source, makeUiEnvelope("uic-3", "open_panel", { panel: "publish_gate" }));
  emitSseCommand(
    source,
    makeUiEnvelope("uic-4", "notify", {
      tone: "success",
      title: "Staged in Studio",
      detail: "Review the 5 checks and ship when ready.",
      action: { label: "Copy Line", copyText: "Your $5 VPS" },
    }),
  );

  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/studio");
  });
  expect(readTextareaValue(await screen.findByLabelText("Main Post Copy"))).toBe(
    "Line 1: Your $5 VPS handles 10,000 SQLite writes/sec.",
  );
  expect(await screen.findByTestId("publish-gate-dialog")).toBeTruthy();
  const toast = await screen.findByTestId("agent-ui-toast");
  expect(toast.textContent).toContain("Staged in Studio");
  expect(toast.textContent).toContain("Review the 5 checks and ship when ready.");
  fireEvent.click(await screen.findByRole("button", { name: "Copy Line" }));
  emitSseCommand(
    source,
    makeUiEnvelope("uic-5", "notify", { tone: "info", title: "Heads up from agent" }),
  );
  expect(await screen.findByText("Heads up from agent")).toBeTruthy();
}

async function runFocusPreservationAndToastActionFlow() {
  const { router } = renderAppAtRoute("/");
  expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeTruthy();
  const drawerWrapper = document.createElement("div");
  drawerWrapper.dataset.agentKeepFocus = "true";
  const input = document.createElement("input");
  input.setAttribute("aria-label", "Ask Agent prompt");
  drawerWrapper.append(input);
  document.body.append(drawerWrapper);
  input.focus();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-nav-keep-focus", "navigate", { route: "/radar", tab: "why" }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/radar");
  });
  expect(document.activeElement).toBe(input);

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-notify-route", "notify", {
        tone: "warning",
        title: "Jump to Settings",
        action: { label: "Go Settings", route: "/settings" },
      }),
    );
  });
  fireEvent.click(await screen.findByRole("button", { name: "Go Settings" }));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/settings");
  });
  drawerWrapper.remove();
}

async function runBurstStageStudioFlow() {
  const { router } = renderAppAtRoute("/");
  expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-burst-composer", "stage_studio", {
        target: "composer",
        content: "Burst draft body stays intact.",
        title: "Burst Draft",
      }),
    );
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-burst-hooks", "stage_studio", {
        target: "hooks",
        lines: ["Burst Hook 1", "Burst Hook 2", "Burst Hook 3", "Burst Hook 4", "Burst Hook 5"],
      }),
    );
  });

  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/studio");
  });
  expect(await screen.findByDisplayValue("Burst Hook 4")).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: /Composer & Linters/iu }));
  expect(readTextareaValue(await screen.findByLabelText("Main Post Copy"))).toBe(
    "Burst draft body stays intact.",
  );
}

describe("Live SSE ui.command bridge & focus preservation", () => {
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", MockBridgeEventSource);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", originalEventSource);
    vi.restoreAllMocks();
  });

  it("navigates to /studio, stages editable draft, opens 5-Check Publish Gate, and shows toast via SSE", async () => {
    mockWorkspaceFetch();
    await runLiveStudioFlow();
    expect(screen.getByText("Heads up from agent")).toBeTruthy();
  });

  it("preserves focus in Ask Agent drawer input during navigation and handles toast route action", async () => {
    mockWorkspaceFetch();
    await runFocusPreservationAndToastActionFlow();
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
  });

  it("queues same-tick stage_studio bursts in FIFO order without dropping earlier payloads", async () => {
    mockWorkspaceFetch();
    await runBurstStageStudioFlow();
    expect(getAgentUiBridgeSnapshot().pendingStudioStages).toHaveLength(0);
  });
});
