import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAppAtRoute } from "../test/test-helpers";
import {
  dispatchAgentUiCommand,
  getAgentUiBridgeSnapshot,
  replayAgentUiCommand,
  resetAgentUiBridgeStore,
} from "./agent-ui-bridge";
import {
  MockBridgeEventSource,
  makeUiEnvelope,
  mockWorkspaceFetch,
  readAgentFocusedAttr,
  readTextareaValue,
} from "./agent-ui-bridge-test-fixtures";

async function assertStudioChartTargets() {
  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-chart", "stage_studio", {
        target: "chart",
        chartAssetId: "before_after",
        title: "Before vs After WAL",
      }),
    );
  });
  expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();
  expect(await screen.findByDisplayValue("Before vs After WAL")).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-chart-asset", "stage_studio", {
        target: "chart",
        chartAssetId: "va-custom-1",
      }),
    );
  });
  expect(await screen.findByDisplayValue("Saved VPS Cost Breakdown")).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-chart-missing", "stage_studio", {
        target: "chart",
        chartAssetId: "va-missing-404",
      }),
    );
  });
  expect(await screen.findByText(/va-missing-404.*not found/iu)).toBeTruthy();
}

async function assertStudioHookIntroChartTargets() {
  renderAppAtRoute("/studio");
  expect(await screen.findByRole("heading", { level: 1, name: "Studio" })).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-hooks", "stage_studio", {
        target: "hooks",
        lines: ["Hook A", "Hook B", "Hook C", "Hook D", "Hook E"],
      }),
    );
  });
  expect(await screen.findByDisplayValue("Hook D")).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-intro", "stage_studio", {
        target: "intro",
        lines: ["I'm 30.", "Solo dev.", "Building offline tools.", "Meet builders."],
      }),
    );
  });
  expect(await screen.findByDisplayValue("I'm 30.")).toBeTruthy();
  expect(screen.queryByTestId("intro-locked-banner")).toBeNull();
  await assertStudioChartTargets();
}

async function assertStudioStarterReplayAndShipOrTrash() {
  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-studio-mode", "set_context", { mode: "studio_mode", value: "v2_studio" }),
    );
  });
  act(() => {
    replayAgentUiCommand(
      makeUiEnvelope("uic-hooks", "stage_studio", {
        target: "starter",
        starterId: "life-1",
        content: "Staged via replay button.",
      }),
    );
  });
  expect(readTextareaValue(await screen.findByLabelText("Main Post Copy"))).toBe(
    "Staged via replay button.",
  );

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-ship-trash", "open_panel", {
        panel: "ship_or_trash",
        postId: "p-remote",
      }),
    );
  });
  const scratchStrip = await screen.findByTestId("studio-scratchpad-strip");
  await waitFor(() => {
    expect(readAgentFocusedAttr(scratchStrip)).toBe("true");
  });
}

async function assertVaultCalibrationAndQuestBridge(
  router: ReturnType<typeof renderAppAtRoute>["router"],
) {
  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-focus-story", "focus_item", { kind: "story", id: "st-99" }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/vault");
  });
  const storyCard = await screen.findByText("Cold Coffee SQLite Benchmark");
  await waitFor(() => {
    expect(readAgentFocusedAttr(storyCard.closest('[data-agent-item="story:st-99"]'))).toBe("true");
  });

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-cal-step", "set_context", { mode: "calibration_step", value: 3 }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/calibration");
  });
  expect(await screen.findByTestId("premium-readiness-box")).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-quest-day", "set_context", { mode: "quest_day", value: 15 }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/");
  });
  const questRow15 = await screen.findByTestId("quest-day-row-15");
  await waitFor(() => {
    expect(readAgentFocusedAttr(questRow15)).toBe("true");
  });
}

async function assertPaletteSettingsAndLabFocus(
  router: ReturnType<typeof renderAppAtRoute>["router"],
) {
  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-palette", "open_panel", { panel: "command_palette" }),
    );
  });
  const paletteInput = await screen.findByPlaceholderText(/Jump to workspace, starter, story/iu);
  fireEvent.keyDown(paletteInput, { key: "Escape" });

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-settings", "open_panel", { panel: "provider_settings" }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/settings");
  });
  expect(getAgentUiBridgeSnapshot().pendingPanel).toBeNull();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("uic-focus-repair", "focus_item", {
        kind: "repair_row",
        id: "under_200_views",
      }),
    );
  });
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/lab");
  });
  const repairText = await screen.findByText("Under 200 views");
  await waitFor(() => {
    expect(
      readAgentFocusedAttr(repairText.closest('[data-agent-item="repair_row:under_200_views"]')),
    ).toBe("true");
  });
}

describe("Agent UI bridge across Studio, Vault, Calibration, Today, Settings & Lab", () => {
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

  it("stages hooks, intro, chart, starter replay, and ship_or_trash in Studio", async () => {
    mockWorkspaceFetch();
    await assertStudioHookIntroChartTargets();
    await assertStudioStarterReplayAndShipOrTrash();
    expect(screen.getByTestId("studio-scratchpad-strip")).toBeTruthy();
  });

  it("focuses story/repair_row items, switches calibration/quest context, and opens panels", async () => {
    mockWorkspaceFetch();
    const { router } = renderAppAtRoute("/studio");
    expect(await screen.findByRole("heading", { level: 1, name: "Studio" })).toBeTruthy();
    await assertVaultCalibrationAndQuestBridge(router);
    await assertPaletteSettingsAndLabFocus(router);
    expect(screen.getByRole("heading", { level: 1, name: "Lab" })).toBeTruthy();
  });
});
