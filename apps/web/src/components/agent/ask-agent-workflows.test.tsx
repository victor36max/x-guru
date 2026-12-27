import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAgentUiBridgeStore } from "../../lib";
import { setupAskAgentFetchMock } from "../../test/ask-agent-mock";
import { setupRadarFetchMock } from "../../test/radar-mock";
import { renderAppAtRoute, setFieldValue } from "../../test/test-helpers";
import { setupVaultLabMockFetch } from "../../test/vault-lab-mocks";
import { applySseEventToTranscript } from "./agent-stream-state";

function runStreamReducerSequence() {
  let state = applySseEventToTranscript(
    [
      {
        id: "a1",
        role: "assistant",
        text: "",
        thinking: "",
        toolCalls: [],
        errorMessage: null,
        isStreaming: true,
      },
    ],
    "a1",
    { event: "turn_start", data: { sessionId: "s1" } },
  );
  state = applySseEventToTranscript(state, "a1", {
    event: "thinking_delta",
    data: { sessionId: "s1", delta: "Step 1" },
  });
  state = applySseEventToTranscript(state, "a1", {
    event: "tool_execution_start",
    data: { sessionId: "s1", toolCallId: "t1", toolName: "xguru_status", args: { a: 1 } },
  });
  state = applySseEventToTranscript(state, "a1", {
    event: "tool_execution_update",
    data: { sessionId: "s1", toolCallId: "t1", toolName: "xguru_status", partialResult: "half" },
  });
  state = applySseEventToTranscript(state, "a1", {
    event: "tool_execution_end",
    data: {
      sessionId: "s1",
      toolCallId: "t1",
      toolName: "xguru_status",
      result: { summary: "done" },
      isError: false,
      durationMs: 14,
    },
  });
  state = applySseEventToTranscript(state, "a1", {
    event: "text_delta",
    data: { sessionId: "s1", delta: "Final answer." },
  });
  return applySseEventToTranscript(state, "a1", { event: "turn_end", data: { sessionId: "s1" } });
}

describe("agent-stream-state reducer edge branches", () => {
  it("handles thinking, tool start/update/end, errors, and turn_end cleanly", () => {
    const state = runStreamReducerSequence();
    expect(state[0]).toMatchObject({
      thinking: "Step 1",
      text: "Final answer.",
      isStreaming: false,
    });
    expect(state[0]?.toolCalls[0]).toMatchObject({
      status: "done",
      durationMs: 14,
      resultText: "done",
    });
    const errored = applySseEventToTranscript(state, "a1", {
      event: "error",
      data: { message: "No AI provider configured in Settings." },
    });
    expect(errored[0]?.errorMessage).toContain("No AI provider configured");
  });
});

async function verifyVaultAndLabTriggers() {
  setupVaultLabMockFetch();
  const vaultView = renderAppAtRoute("/vault");
  fireEvent.click(await screen.findByRole("tab", { name: /3-Topic Lock & Profile/iu }));
  fireEvent.click(await screen.findByTestId("vault-profile-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByTestId("vault-topics-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  vaultView.unmount();

  setupVaultLabMockFetch();
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));
  fireEvent.click(await screen.findByTestId("lab-stall-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByTestId("lab-repair-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByRole("tab", { name: /Health & Shadowban/iu }));
  fireEvent.click(await screen.findByTestId("lab-health-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
}

async function verifyRadarTriggers() {
  setupRadarFetchMock({ withPublishedPost: true });
  renderAppAtRoute("/radar");
  expect(screen.queryByTestId("moving-train-offline-notice")).toBeNull();
  fireEvent.click(await screen.findByTestId("find-moving-trains-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByTestId("quote-coach-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByRole("tab", { name: /Why\?.*Inbox, Triage & CRM/iu }));
  fireEvent.click(await screen.findByTestId("why-sync-triage-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByTestId("critic-triage-ask-agent-btn"));
}

async function verifyCalibrationAndCommandPaletteTriggers() {
  setupAskAgentFetchMock({ configured: false });
  renderAppAtRoute("/calibration");
  setFieldValue(
    await screen.findByLabelText(/Paste up to 10 recent original posts/iu),
    "Excited to share my new launch!",
  );
  fireEvent.click(screen.getByRole("button", { name: /Continue to S vs F Audit/iu }));
  fireEvent.click(await screen.findByTestId("calibration-audit-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));
  fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByText(/Ask Agent \(Pi Coach Drawer\)/iu));
}

describe("Agent-Driven Workflow Buttons across Vault, Radar, Lab & Calibration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("launches Ask Agent from Vault Profile/Topics and Lab Stall/Repair/Health", async () => {
    await verifyVaultAndLabTriggers();
    expect(screen.getByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("launches Ask Agent from Radar Moving Trains, Quote Coach, Why? Inbox, and Critic Triage", async () => {
    await verifyRadarTriggers();
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("launches Ask Agent from Calibration Day-Zero Audit and Command Palette", async () => {
    await verifyCalibrationAndCommandPaletteTriggers();
    await waitFor(() => {
      expect(screen.getByTestId("ask-agent-drawer")).toBeTruthy();
    });
  });
});
