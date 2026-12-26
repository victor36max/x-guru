import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readInputValue, renderAppAtRoute, setFieldValue } from "../test/test-helpers";
import { setupGuardrailsFetch } from "../test/today-guardrail-mocks";

const originalClipboard = navigator.clipboard;

function mockClipboard(impl: { writeText: (text: string) => Promise<void> } | null) {
  Object.defineProperty(navigator, "clipboard", {
    value: impl,
    configurable: true,
  });
}

async function runAuditionAndBreakoutChecks() {
  mockClipboard({ writeText: vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()) });
  setupGuardrailsFetch({
    views: 118,
    secondAuditionViews: 42,
    replyCount: 65,
    includeBreakouts: true,
    includeSelfQuote: true,
    includeExpiredScratch: true,
  });
  renderAppAtRoute("/");

  const breakout = await screen.findByTestId("breakout-v2-banner");
  expect(breakout.textContent).toContain("6.4x Median Breakout");
  expect(breakout.textContent).toContain("+1 more");

  const audition = screen.getByTestId("audition-hud-card");
  const switcher = within(audition).getByTestId("concurrent-auditions-switcher");
  expect(switcher.textContent).toContain("100% → 63% → 44% → 25%");
  expect(switcher.textContent).toContain("Post #1 (100%)");
  expect(switcher.textContent).toContain("Post #2 (63%)");

  fireEvent.click(within(switcher).getByRole("radio", { name: /Post #2 \(63%\)/iu }));
  const viewsInput = within(audition).getByLabelText("Manual 2-hour view count");
  expect(readInputValue(viewsInput)).toBe("42");

  setFieldValue(viewsInput, "-10");
  fireEvent.click(within(audition).getByRole("button", { name: "Log Views" }));
  expect(await within(audition).findByText(/Enter a non-negative view count/iu)).toBeTruthy();

  setFieldValue(viewsInput, "220");
  fireEvent.click(within(audition).getByRole("button", { name: "Log Views" }));
  await waitFor(() => {
    expect(audition.textContent).toContain("Graduated 200-view door");
  });

  const selfQuoteCard = screen.getByTestId("self-quote-nudges-card");
  fireEvent.click(within(selfQuoteCard).getByRole("button", { name: "Copy Text" }));
  expect(await within(selfQuoteCard).findByText("Copied")).toBeTruthy();

  const expiredList = screen.getByTestId("expired-scratch-list");
  fireEvent.click(within(expiredList).getByRole("button", { name: "Trash expired scratchpad" }));
  await waitFor(() => {
    expect(screen.queryByTestId("expired-scratch-list")).toBeNull();
  });
}

async function runReplyFrictionAndScoreboardChecks() {
  mockClipboard({ writeText: vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()) });
  setupGuardrailsFetch({ views: -1, replyCount: 80, paceStatus: "burst" });
  renderAppAtRoute("/");

  const replyCard = await screen.findByTestId("reply-cap-pace-card");
  expect(await within(replyCard).findByText("80/80 Brake")).toBeTruthy();
  fireEvent.click(within(replyCard).getByRole("button", { name: /Log offline reply/iu }));
  expect(await within(replyCard).findByText(/Hard cap \(80\/80\) reached/iu)).toBeTruthy();

  const logReplyBtn = within(replyCard).getByRole("button", { name: "Log Reply" });
  expect(logReplyBtn.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(logReplyBtn);
  expect(within(replyCard).queryByText(/Enter both a @handle/iu)).toBeNull();

  fireEvent.click(within(replyCard).getByRole("checkbox", { name: /Override 80\/80 brake/iu }));
  expect(logReplyBtn.getAttribute("aria-disabled")).toBeNull();
  fireEvent.click(logReplyBtn);
  expect(await within(replyCard).findByText(/Enter both a @handle/iu)).toBeTruthy();

  setFieldValue(within(replyCard).getByLabelText("Target @handle"), "@peer");
  setFieldValue(
    within(replyCard).getByLabelText("Reply text (logged locally)"),
    "What are you building?",
  );
  fireEvent.click(logReplyBtn);
  await waitFor(() => {
    expect(replyCard.textContent).toContain("81 / 80");
  });
  expect(logReplyBtn.getAttribute("aria-disabled")).toBe("true");

  const scoreboard = screen.getByTestId("public-goal-scoreboard");
  expect(scoreboard.textContent).toContain("6.7% there");
  fireEvent.click(within(scoreboard).getByRole("radio", { name: "10K" }));
  expect(scoreboard.textContent).toContain("0.7% there");
  fireEvent.click(within(scoreboard).getByRole("button", { name: "Copy Scoreboard Line" }));
  expect(await within(scoreboard).findByText("Copied Update")).toBeTruthy();
  fireEvent.click(
    within(scoreboard).getByRole("switch", { name: "Enable Public Goal Scoreboard" }),
  );
  expect(scoreboard.textContent).toContain("Turn on when you want a simple public goal line");
}

async function runErrorAndClipboardFallbackChecks() {
  mockClipboard(null);
  setupGuardrailsFetch({
    views: 50,
    metricsFails: true,
    replyFails: true,
    deleteFails: true,
    includeSelfQuote: true,
    includeExpiredScratch: true,
  });
  renderAppAtRoute("/");
  const audition = await screen.findByTestId("audition-hud-card");
  fireEvent.click(await within(audition).findByRole("button", { name: "Log Views" }));
  expect(await within(audition).findByText(/Metrics rejected/iu)).toBeTruthy();

  const replyCard = screen.getByTestId("reply-cap-pace-card");
  fireEvent.click(within(replyCard).getByRole("button", { name: /Log offline reply/iu }));
  setFieldValue(within(replyCard).getByLabelText("Target @handle"), "@peer");
  setFieldValue(within(replyCard).getByLabelText("Reply text (logged locally)"), "Nice chart");
  fireEvent.click(within(replyCard).getByRole("button", { name: "Log Reply" }));
  expect(await within(replyCard).findByText(/Reply log failed/iu)).toBeTruthy();

  const selfQuoteCard = screen.getByTestId("self-quote-nudges-card");
  fireEvent.click(within(selfQuoteCard).getByRole("button", { name: "Copy Text" }));
  expect(await within(selfQuoteCard).findByText(/Clipboard unavailable/iu)).toBeTruthy();
  expect(within(selfQuoteCard).queryByText("Copied")).toBeNull();

  const expiredList = screen.getByTestId("expired-scratch-list");
  fireEvent.click(within(expiredList).getByRole("button", { name: "Trash expired scratchpad" }));
  expect(await within(expiredList).findByText(/Scratchpad delete denied/iu)).toBeTruthy();

  const scoreboard = screen.getByTestId("public-goal-scoreboard");
  fireEvent.click(within(scoreboard).getByRole("button", { name: "Copy Scoreboard Line" }));
  expect(await within(scoreboard).findByText(/Clipboard unavailable/iu)).toBeTruthy();
  expect(within(scoreboard).queryByText("Copied Update")).toBeNull();
}

async function runStageDefaultOffCheck() {
  setupGuardrailsFetch({ views: -1, currentStage: "1k_10k" });
  renderAppAtRoute("/");
  const scoreboard = await screen.findByTestId("public-goal-scoreboard");
  await waitFor(() => {
    expect(scoreboard.textContent).toContain("Turn on when you want a simple public goal line");
  });
  const toggle = within(scoreboard).getByRole("switch", {
    name: "Enable Public Goal Scoreboard",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(toggle);
  expect(scoreboard.textContent).toContain("6.7% there");
}

describe("TodayWorkspace — Guardrails, Scoreboard & Stubs", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it("handles concurrent 2h Auditions, Breakout V2, Self-Quote, and 24h Scratchpad", async () => {
    await runAuditionAndBreakoutChecks();
    expect(screen.getByTestId("self-quote-nudges-card")).toBeTruthy();
  });

  it("enforces 80/80 reply brake override and Pre-1K Scoreboard", async () => {
    await runReplyFrictionAndScoreboardChecks();
    expect(screen.getByTestId("public-goal-scoreboard")).toBeTruthy();
  });

  it("defaults Public Goal Scoreboard OFF for 1k_10k accounts after profile loads", async () => {
    await runStageDefaultOffCheck();
    expect(screen.getByTestId("public-goal-scoreboard")).toBeTruthy();
  });

  it("handles guardrail errors, clipboard unavailability, and renders 4 workspace stubs", async () => {
    await runErrorAndClipboardFallbackChecks();

    const routes: readonly [string, string][] = [
      ["/studio", "Studio"],
      ["/radar", "Radar & Rooms"],
      ["/vault", "Vault"],
      ["/lab", "Lab"],
    ];
    for (const [path, heading] of routes) {
      const view = renderAppAtRoute(path);
      // Sequential route mount/unmount verification
      // oxlint-disable-next-line no-await-in-loop
      expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
      view.unmount();
    }
  });
});
