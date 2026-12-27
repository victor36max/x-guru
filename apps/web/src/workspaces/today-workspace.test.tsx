import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetStageVisibilityStore, setOnboardingBypassed } from "../lib";
import {
  extractUrl,
  getActiveAgentEntries,
  jsonResponse,
  makeProfileResponse,
  readInputValue,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";
import { setupTodayFetch } from "../test/today-test-mocks";

const agent = createAgent();

async function runSprintAndLinesFlow() {
  setupTodayFetch({ handle: "", offlineAnchor: "", lines: [] });
  renderAppAtRoute("/");
  expect(await screen.findByText(/Run your 3-minute Day-Zero Calibration first/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("checkbox", { name: /10m — Read your three topics/iu }));
  await waitFor(() => {
    expect(screen.getByText(/1 \/ 6 slots · 10 \/ 60m/iu)).toBeTruthy();
  });
  expect(screen.getByTestId("sprint-block-morning").textContent).toContain("10m + 10m = 20m");
  expect(screen.getByTestId("sprint-block-lunch").textContent).toContain("5m + 5m + 10m = 20m");
  expect(screen.getByTestId("sprint-block-evening").textContent).toContain("10m + 5m + 5m = 20m");

  fireEvent.click(screen.getByRole("button", { name: "Start 20m" }));
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByTestId("block-timer-display").textContent).toBe("20:00");

  fireEvent.click(screen.getByRole("checkbox", { name: /Block 1/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Block 2/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Block 3/iu }));
  expect(await screen.findByTestId("sprint-wrapup-screen")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /^60 minutes done/iu }));

  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText(/Write one concrete line before saving/iu)).toBeTruthy();
  setFieldValue(screen.getByLabelText("Line for tomorrow"), "Concrete screenshot beat thread");
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText(/Concrete screenshot beat thread/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Remove line: Concrete screenshot/iu }));
  await waitFor(() => {
    expect(screen.getByText(/Capture 3 raw lines/iu)).toBeTruthy();
  });
}

async function runQuestAndFocusFlow() {
  setupTodayFetch();
  renderAppAtRoute("/");
  const spotlight = await screen.findByTestId("active-quest-spotlight");
  expect(spotlight.textContent).toContain("Day 2 of 30");

  setFieldValue(screen.getByLabelText("Mission evidence or note"), "Updated PFP & bio");
  fireEvent.click(within(spotlight).getByRole("button", { name: "Save Note" }));
  expect(await screen.findByText(/Saved note: Updated PFP & bio/iu)).toBeTruthy();

  fireEvent.click(within(spotlight).getByRole("button", { name: "Complete Day 2" }));
  await waitFor(() => {
    expect(screen.getByTestId("active-quest-spotlight").textContent).toContain("Day 3 of 30");
  });

  fireEvent.click(screen.getByRole("tab", { name: "D22–30 · Ride" }));
  expect((await screen.findByTestId("quest-day-row-25")).textContent).toContain("Self-Quote");
  const day30 = screen.getByTestId("quest-day-row-30");
  fireEvent.click(within(day30).getByRole("button", { name: "Skip" }));
  fireEvent.click(within(day30).getByRole("button", { name: "Complete" }));

  const guard = screen.getByTestId("month-focus-guard");
  fireEvent.click(within(guard).getByRole("radio", { name: /Month 3/iu }));
  fireEvent.click(within(guard).getByRole("button", { name: "Log Side Project" }));
  expect(guard.textContent).toContain("Don't Start a Podcast");
  fireEvent.click(within(guard).getByRole("button", { name: "Reset" }));
  expect(guard.textContent).toContain("Focus Locked In");
}

async function runDailyLogAndAgentFlow() {
  setupTodayFetch();
  renderAppAtRoute("/");
  const logCard = await screen.findByTestId("daily-log-card");
  const followersInput = await within(logCard).findByLabelText("Followers Snapshot");
  const strangeInput = within(logCard).getByLabelText("One Strange Thing");
  setFieldValue(followersInput, "-5");
  fireEvent.click(within(logCard).getByRole("button", { name: /Save 5-Min Daily Log/iu }));
  expect(await within(logCard).findByText(/non-negative number/iu)).toBeTruthy();
  expect(followersInput.getAttribute("aria-invalid")).toBe("true");
  expect(strangeInput.getAttribute("aria-invalid")).not.toBe("true");

  setFieldValue(followersInput, "92");
  setFieldValue(strangeInput, "4-line list got 14 saves.");
  fireEvent.click(within(logCard).getByRole("button", { name: /Save 5-Min Daily Log/iu }));
  expect(await within(logCard).findByText(/5-minute daily log saved/iu)).toBeTruthy();

  const entries = getActiveAgentEntries(agent);
  expect(entries.length).toBeGreaterThan(0);
  expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
}

async function runDelayedProfileHydrationFlow() {
  setOnboardingBypassed(true);
  const baseFetch = setupTodayFetch();
  const originalImpl = baseFetch.getMockImplementation();
  let resolveProfile: ((value: Response) => void) | undefined;
  baseFetch.mockImplementation((input, init) => {
    if (extractUrl(input).includes("/api/profile")) {
      return new Promise<Response>((resolve) => {
        resolveProfile = resolve;
      });
    }
    return originalImpl === undefined
      ? Promise.reject(new Error("unmocked"))
      : originalImpl(input, init);
  });

  renderAppAtRoute("/");
  const logCard = await screen.findByTestId("daily-log-card");
  const followersInput = await within(logCard).findByLabelText("Followers Snapshot");
  expect(readInputValue(followersInput)).toBe("");

  resolveProfile?.(
    jsonResponse(makeProfileResponse({ handle: "delayed_user", followerCount: 123 })),
  );
  await waitFor(() => {
    expect(readInputValue(followersInput)).toBe("123");
  });
}

describe("TodayWorkspace — Sprint & 3h Allocator", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("completes slots, triggers wrap-up, and manages tomorrow lines", async () => {
    await runSprintAndLinesFlow();
    expect(screen.getByTestId("sprint-wrapup-screen")).toBeTruthy();
  });

  it("scales daily volume in 3h Allocator without lengthening posts", async () => {
    setupTodayFetch();
    renderAppAtRoute("/");
    expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "3h Scaler" }));
    const allocator = await screen.findByTestId("volume-scaling-allocator");
    expect(allocator.textContent).toContain("180 min total");
    expect(allocator.textContent).toContain("100% → 63% → 44% → 25%");
    fireEvent.click(within(allocator).getByRole("radio", { name: "60m (Standard)" }));
    expect(allocator.textContent).toContain("60 min total");
  });
});

describe("TodayWorkspace — Quest, Focus Guard & Daily Log", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
  });

  it("operates Day 1-30 Mission Engine and Month 2-3 Guard", async () => {
    await runQuestAndFocusFlow();
    expect(screen.getByTestId("month-focus-guard")).toBeTruthy();
  });

  it("saves 5-Min Daily Log and exposes named controls for createAgent()", async () => {
    await runDailyLogAndAgentFlow();
    expect(screen.getByTestId("daily-log-card")).toBeTruthy();
  });

  it("hydrates DailyLog followers when profile resolves after todayQuery", async () => {
    await runDelayedProfileHydrationFlow();
    expect(screen.getByTestId("daily-log-card")).toBeTruthy();
  });
});

describe("TodayWorkspace — Error Recovery", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("handles load, sprint rollback, line, and quest errors cleanly", async () => {
    setupTodayFetch({
      todayFails: true,
      addLineFails: true,
      sprintPatchFails: true,
      questPatchFails: true,
      questComplete: true,
    });
    renderAppAtRoute("/");
    expect(await screen.findByText(/Could not load Today cockpit data/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/30 \/ 30 days/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Block 1/iu }));
    expect(await screen.findByText(/Sprint write failed/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    setFieldValue(screen.getByLabelText("Line for tomorrow"), "Extra line");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText(/Line limit reached/iu)).toBeTruthy();
    fireEvent.click(
      within(screen.getByTestId("quest-day-row-22")).getByRole("button", { name: "Reopen" }),
    );
    expect(await screen.findByText(/Quest update denied/iu)).toBeTruthy();
  });
});
