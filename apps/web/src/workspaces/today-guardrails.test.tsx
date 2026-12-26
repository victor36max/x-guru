import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAppAtRoute, setFieldValue } from "../test/test-helpers";
import { setupGuardrailsFetch } from "../test/today-guardrail-mocks";

async function runAuditionAndBreakoutChecks() {
  setupGuardrailsFetch({
    views: 118,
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
  setFieldValue(within(audition).getByLabelText("Manual 2-hour view count"), "-10");
  fireEvent.click(within(audition).getByRole("button", { name: "Log Views" }));
  expect(await within(audition).findByText(/Enter a non-negative view count/iu)).toBeTruthy();

  setFieldValue(within(audition).getByLabelText("Manual 2-hour view count"), "220");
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
  setupGuardrailsFetch({ views: -1, replyCount: 80, paceStatus: "burst" });
  renderAppAtRoute("/");

  const replyCard = await screen.findByTestId("reply-cap-pace-card");
  expect(await within(replyCard).findByText("80/80 Brake")).toBeTruthy();
  fireEvent.click(within(replyCard).getByRole("button", { name: /Log offline reply/iu }));
  expect(await within(replyCard).findByText(/Hard cap \(80\/80\) reached/iu)).toBeTruthy();
  fireEvent.click(within(replyCard).getByRole("button", { name: "Log Reply" }));
  expect(await within(replyCard).findByText(/Enter both a @handle/iu)).toBeTruthy();

  setFieldValue(within(replyCard).getByLabelText("Target @handle"), "@peer");
  setFieldValue(
    within(replyCard).getByLabelText("Reply text (logged locally)"),
    "What are you building?",
  );
  fireEvent.click(within(replyCard).getByRole("button", { name: "Log Reply" }));
  await waitFor(() => {
    expect(replyCard.textContent).toContain("81 / 80");
  });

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

describe("TodayWorkspace — Guardrails, Scoreboard & Stubs", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("handles active 2h Audition HUD, Breakout V2, Self-Quote, and 24h Scratchpad", async () => {
    await runAuditionAndBreakoutChecks();
    expect(screen.getByTestId("self-quote-nudges-card")).toBeTruthy();
  });

  it("handles 80/80 reply brake, offline reply logging, and Pre-1K Scoreboard", async () => {
    await runReplyFrictionAndScoreboardChecks();
    expect(screen.getByTestId("public-goal-scoreboard")).toBeTruthy();
  });

  it("handles guardrail errors and renders 4 workspace stubs", async () => {
    setupGuardrailsFetch({ views: 50, metricsFails: true, replyFails: true });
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
