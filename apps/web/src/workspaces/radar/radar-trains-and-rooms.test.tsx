import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAppAtRoute, setFieldValue } from "../../test/test-helpers";
import { setupRadarFetchMock } from "../../test/radar-mock";

function installClipboardMock() {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn<(text: string) => Promise<void>>().mockResolvedValue() },
    configurable: true,
  });
}

async function runQuoteCoachChecks() {
  const coach = screen.getByTestId("quote-coach-card");
  fireEvent.click(within(coach).getByRole("button", { name: "Run 6-Point Preflight" }));
  expect(await within(coach).findByText(/Write your standalone quote sentence/iu)).toBeTruthy();

  setFieldValue(
    within(coach).getByLabelText("Source X Post URL"),
    "https://x.com/founder/status/1234567890",
  );
  setFieldValue(within(coach).getByLabelText("Source Post Age (minutes)"), "");
  expect(screen.getByTestId("train-status-badge").textContent).toContain("Station");
  fireEvent.click(within(coach).getByRole("button", { name: "Run 6-Point Preflight" }));
  expect(
    await within(coach).findByText(/source post age in minutes before running checks/iu),
  ).toBeTruthy();

  setFieldValue(within(coach).getByLabelText("Source Post Age (minutes)"), "420");
  expect(screen.getByTestId("train-status-badge").textContent).toContain("Station");

  setFieldValue(within(coach).getByLabelText("Source Post Age (minutes)"), "180");
  expect(screen.getByTestId("train-status-badge").textContent).toContain("Slowing Train");

  setFieldValue(within(coach).getByLabelText("Source Post Age (minutes)"), "30");
  expect(screen.getByTestId("train-status-badge").textContent).toContain("Moving Train");

  setFieldValue(
    within(coach).getByLabelText(/Your Standalone Quote/iu),
    "No, and here is why: cutting build time from 14m to 90s doubled our shipping cadence.",
  );
  setFieldValue(
    within(coach).getByLabelText(/The Thing You Left Out/iu),
    "We still run full E2E before every release.",
  );
  fireEvent.click(within(coach).getByRole("button", { name: "Run 6-Point Preflight" }));
  expect(await within(coach).findByText(/6\/6 Moving-Train checks passed/iu)).toBeTruthy();

  fireEvent.click(within(coach).getByRole("button", { name: "Copy Quote" }));
  fireEvent.click(within(coach).getByRole("button", { name: "Save to Tracker" }));
  expect(await within(coach).findByText(/Saved published quote/iu)).toBeTruthy();
}

async function runFirstTwentyAndSelfQuoteChecks() {
  const tracker = screen.getByTestId("first-20-tracker");
  setFieldValue(within(tracker).getByLabelText("Responder @Handle"), "@alice_dev");
  setFieldValue(within(tracker).getByLabelText("Your Human Reply"), "Thanks!");
  fireEvent.click(within(tracker).getByRole("button", { name: /Log Human Reply/iu }));
  expect(await within(tracker).findByText(/Rewrite receptionist/iu)).toBeTruthy();

  setFieldValue(
    within(tracker).getByLabelText("Your Human Reply"),
    "This truly is a testament to transformative game-changer synergies—let's delve deeper!",
  );
  fireEvent.click(within(tracker).getByRole("button", { name: /Log Human Reply/iu }));
  expect(
    await within(tracker).findByText(/Rewrite receptionist or generic AI-slop/iu),
  ).toBeTruthy();

  setFieldValue(
    within(tracker).getByLabelText("Your Human Reply"),
    "Which part took longest on your team?",
  );
  fireEvent.click(within(tracker).getByRole("checkbox", { name: /Mutual follower/iu }));
  fireEvent.click(within(tracker).getByRole("button", { name: /Log Human Reply/iu }));
  expect(
    await within(tracker).findByText(/Logged moving-train reply to @alice_dev/iu),
  ).toBeTruthy();
  expect(screen.getByTestId("first-20-count").textContent).toContain("1 / 20");

  const selfQuote = screen.getByTestId("next-day-self-quote-card");
  expect(selfQuote.textContent).not.toContain("Old quote from two days ago");
  const draftButtons = within(selfQuote).getAllByRole("button", { name: "Draft Self-Quote" });
  expect(draftButtons).toHaveLength(1);
  fireEvent.click(draftButtons[0]!);
  fireEvent.click(within(selfQuote).getByRole("button", { name: "Copy Self-Quote" }));
  expect(await within(selfQuote).findByText(/Copied next-day self-quote text/iu)).toBeTruthy();
}

async function runStrangerRoomsFlow() {
  fireEvent.click(screen.getByRole("tab", { name: /Stranger Rooms/iu }));
  const flow = screen.getByTestId("stranger-room-flow");
  expect(within(flow).getByTestId("step4-locked-hint")).toBeTruthy();
  const lockedLink = within(flow).getByText("Open Reply in X");
  expect(lockedLink.getAttribute("href")).toBeNull();
  expect(lockedLink.getAttribute("tabindex")).toBe("-1");

  const responders = screen.getByTestId("unanswered-responders-card");
  setFieldValue(within(responders).getByLabelText("Responder @Handle"), "@maker_jane");
  setFieldValue(within(responders).getByLabelText("What they introduced"), "Building local CRM");
  fireEvent.click(within(responders).getByRole("button", { name: "Add Responder" }));
  expect(screen.getByTestId("unanswered-count").textContent).toContain("1 open");
  fireEvent.click(within(responders).getByRole("button", { name: "Reply in 4-Step" }));

  fireEvent.click(within(flow).getByRole("checkbox", { name: /Step 2 complete/iu }));
  fireEvent.click(within(flow).getByRole("checkbox", { name: /Step 3 complete/iu }));
  expect(within(flow).queryByTestId("step4-locked-hint")).toBeNull();

  fireEvent.click(within(flow).getByRole("button", { name: /Insert.*What are you building/iu }));
  fireEvent.click(within(flow).getByRole("button", { name: /Number/iu }));
  setFieldValue(within(flow).getByLabelText(/Your Standalone Reply/iu), "Great post, bro!");
  fireEvent.click(within(flow).getByRole("button", { name: "Log Stranger-Room Reply" }));
  expect(await within(flow).findByText(/Fix flagged generic slop/iu)).toBeTruthy();

  setFieldValue(
    within(flow).getByLabelText(/Your Standalone Reply/iu),
    "What are you building first for your local CRM sync?",
  );
  fireEvent.click(within(flow).getByRole("button", { name: "Log Stranger-Room Reply" }));
  expect(await within(flow).findByText(/Logged stranger-room reply to @maker_jane/iu)).toBeTruthy();

  const launcher = screen.getByTestId("lets-connect-launcher");
  fireEvent.click(within(launcher).getByRole("button", { name: "Direct Topic" }));
  fireEvent.click(within(launcher).getByRole("button", { name: "Copy Post" }));
  fireEvent.click(within(launcher).getByRole("button", { name: "Save Post" }));
  expect(await within(launcher).findByText(/Saved "Let's Connect" post/iu)).toBeTruthy();
}

describe("RadarWorkspace Offline Quote Coach & Stranger Rooms", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installClipboardMock();
  });
  afterEach(() => vi.restoreAllMocks());

  it("recovers from load error and runs offline Quote Coach, First-20, and 18-24h Self-Quote", async () => {
    setupRadarFetchMock({ failLoadOnce: true, withPublishedPost: true });
    renderAppAtRoute("/radar");

    expect(await screen.findByText(/Could not load Radar & Rooms data/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("quote-coach-card")).toBeTruthy();

    await runQuoteCoachChecks();
    await runFirstTwentyAndSelfQuoteChecks();
  });

  it("enforces Stranger-Room 4-Step flow, locked link state, and Let's Connect launcher", async () => {
    setupRadarFetchMock({ withPublishedPost: true });
    renderAppAtRoute("/radar");
    expect(await screen.findByTestId("quote-coach-card")).toBeTruthy();

    await runStrangerRoomsFlow();
  });
});

describe("RadarWorkspace X API ON Moving-Train Radar", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installClipboardMock();
  });
  afterEach(() => vi.restoreAllMocks());

  it("supports X API ON manual moving-train estimate, fetch, and Load into Coach", async () => {
    setupRadarFetchMock({ xApiEnabled: true, withPublishedPost: false });
    renderAppAtRoute("/radar");

    const radar = await screen.findByTestId("moving-train-xapi-radar");
    expect(screen.getByTestId("radar-xapi-mode").textContent).toContain("X API ON");

    fireEvent.click(within(radar).getByRole("button", { name: "Preview 1-Call Estimate" }));
    expect(await within(radar).findByTestId("moving-train-estimate")).toBeTruthy();

    fireEvent.click(within(radar).getByRole("button", { name: "Fetch <2h Climbing Trains" }));
    expect(await within(radar).findByTestId("moving-train-results")).toBeTruthy();
    fireEvent.click(within(radar).getByRole("button", { name: "Load into Coach" }));

    const coach = screen.getByTestId("quote-coach-card");
    expect(within(coach).getByLabelText("Source X Post URL")).toHaveProperty(
      "value",
      "https://x.com/i/status/9988776655",
    );
  });

  it("shows blocked error when moving-train X API sync fails", async () => {
    setupRadarFetchMock({ xApiEnabled: true, failMovingTrainsSync: true });
    renderAppAtRoute("/radar");

    const radar = await screen.findByTestId("moving-train-xapi-radar");
    fireEvent.click(within(radar).getByRole("button", { name: "Fetch <2h Climbing Trains" }));
    expect(await within(radar).findByText(/Daily budget exceeded/iu)).toBeTruthy();
  });
});
