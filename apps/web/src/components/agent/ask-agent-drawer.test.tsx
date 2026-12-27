import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAgentUiBridgeStore } from "../../lib";
import { setupAskAgentFetchMock } from "../../test/ask-agent-mock";
import { getActiveAgentEntries, renderAppAtRoute, setFieldValue } from "../../test/test-helpers";

const agent = createAgent();

async function runStreamingAndReplayFlow(capturedTurns: Record<string, unknown>[]) {
  fireEvent.keyDown(window, { key: "j", metaKey: true });
  const drawer = await screen.findByTestId("ask-agent-drawer");
  expect(drawer.textContent).toContain("Agent never auto-posts, auto-replies, or auto-DMs.");
  expect(await screen.findByTestId("agent-skill-launcher")).toBeTruthy();
  expect(getActiveAgentEntries(agent).every((entry) => Boolean(entry.label))).toBe(true);

  const input = screen.getByTestId("ask-agent-input");
  setFieldValue(input, "/hook");
  const slashMenu = await screen.findByTestId("agent-slash-menu");
  fireEvent.click(within(slashMenu).getByRole("button", { name: /\/hook-lab/iu }));
  expect(screen.getByText(/Robot active:/iu)).toBeTruthy();

  setFieldValue(input, "Rewrite my weak hook about SQLite WAL.");
  fireEvent.click(screen.getByTestId("ask-agent-send-btn"));
  expect(
    await screen.findByText(/I staged a sharper stranger-first hook in Studio/iu),
  ).toBeTruthy();
  expect(screen.getByTestId("agent-tool-card-xguru_ui_stage_studio")).toBeTruthy();
  expect(capturedTurns).toHaveLength(1);

  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain("12GB");
  });
  setFieldValue(screen.getByLabelText("Main Post Copy"), "");
  fireEvent.click(screen.getByTestId("agent-ui-replay-btn"));
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain("12GB");
  });
}

async function verifyUnconfiguredCtaFlow() {
  setupAskAgentFetchMock({ configured: false });
  const { router } = renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("ask-agent-trigger"));
  expect(await screen.findByTestId("ask-agent-unconfigured-provider")).toBeTruthy();
  fireEvent.click(screen.getByTestId("ask-agent-connect-provider"));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/settings");
  });
}

async function verifyTodayAgentTriggers() {
  const capturedTurns: Record<string, unknown>[] = [];
  setupAskAgentFetchMock({ configured: true, capturedTurns });
  const { router } = renderAppAtRoute("/");
  fireEvent.click(await screen.findByTestId("quest-spotlight-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  await waitFor(() => {
    expect(capturedTurns.length).toBeGreaterThanOrEqual(1);
  });
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  await router.navigate({ to: "/" });
  fireEvent.click(await screen.findByTestId("audition-hud-ask-agent-btn"));
}

async function verifyDesktopMenuAskAgentFlow() {
  setupAskAgentFetchMock({ configured: true });
  const bridgeState: { listener: (() => void) | null } = { listener: null };
  const unsubscribe = vi.fn<() => void>();
  Object.defineProperty(window, "xguruDesktop", {
    configurable: true,
    value: {
      isDesktop: true,
      onOpenAskAgent: (listener: () => void) => {
        bridgeState.listener = listener;
        return unsubscribe;
      },
    },
  });
  try {
    const rendered = renderAppAtRoute("/");
    await waitFor(() => {
      expect(bridgeState.listener).not.toBeNull();
    });
    expect(screen.queryByTestId("ask-agent-drawer")).toBeNull();
    bridgeState.listener?.();
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
    rendered.unmount();
    return unsubscribe;
  } finally {
    Object.defineProperty(window, "xguruDesktop", { configurable: true, value: undefined });
  }
}

describe("Persistent Ask Agent Drawer (Cmd+J, streaming, tools, Studio staging & unconfigured CTA)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("toggles via Cmd+J and TopStatusStrip, streams thinking/tools/text, replays UI action, and stages Studio Composer", async () => {
    const capturedTurns: Record<string, unknown>[] = [];
    setupAskAgentFetchMock({ configured: true, capturedTurns });
    renderAppAtRoute("/studio");
    expect(await screen.findByLabelText("Main Post Copy")).toBeTruthy();
    await runStreamingAndReplayFlow(capturedTurns);
    fireEvent.click(screen.getByTestId("agent-new-chat-btn"));
    expect(await screen.findByTestId("agent-transcript-empty")).toBeTruthy();
    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    await waitFor(() => {
      expect(screen.queryByTestId("ask-agent-drawer")).toBeNull();
    });
    fireEvent.click(screen.getByTestId("ask-agent-trigger"));
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("renders instructive empty state when zero providers are configured and navigates to /settings", async () => {
    await verifyUnconfiguredCtaFlow();
    expect(screen.queryByTestId("ask-agent-drawer")).toBeNull();
  });

  it("triggers contextual Ask Agent from Today Quest Spotlight and Audition HUD", async () => {
    await verifyTodayAgentTriggers();
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("opens Ask Agent drawer when Electron menu bar fires xguruDesktop.onOpenAskAgent", async () => {
    const unsubscribe = await verifyDesktopMenuAskAgentFlow();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
