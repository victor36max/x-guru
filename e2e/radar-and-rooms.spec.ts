import { type Page, expect, test } from "@playwright/test";
import { enableFullCockpitMode } from "./e2e-helpers";
import { startIsolatedXApiStack } from "./xapi-mock-harness";

function trackPageErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

async function runOfflineMovingTrainChecks(page: Page) {
  await expect(page.getByTestId("moving-train-offline-notice")).toHaveCount(0);
  await expect(page.getByTestId("find-moving-trains-agent-btn")).toBeVisible();
  const coach = page.getByTestId("quote-coach-card");
  await coach
    .getByLabel("Source X Post URL")
    .fill("https://x.com/founder/status/2134111191274328459");
  await coach.getByLabel("Source Post Age (minutes)").fill("35");
  await coach
    .getByLabel(/Your Standalone Quote/u)
    .fill("No, and here is why: cutting build times from 14m to 90s doubled our shipped releases.");
  await coach
    .getByLabel(/The Thing You Left Out/u)
    .fill("One exception: database migrations still run a 5-minute manual check.");
  await coach.getByRole("button", { name: "Run 6-Point Preflight" }).click();
  await expect(coach.getByTestId("quote-preflight-score")).toContainText("6 / 6");
  await coach.getByRole("button", { name: "Save to Tracker" }).click();
  await expect(coach.getByText(/Saved published quote/u)).toBeVisible();
  await expect(page.getByTestId("next-day-self-quote-card")).toContainText(
    /1 saved quote queued for tomorrow/u,
  );

  const tracker = page.getByTestId("first-20-tracker");
  await tracker.getByLabel("Responder @Handle").fill("@alice_dev");
  await tracker.getByLabel("Your Human Reply").fill("Which step cut the most time on your repo?");
  await tracker.getByRole("button", { name: /Log Human Reply/u }).click();
  await expect(tracker.getByTestId("first-20-count")).toContainText("1 / 20");
}

async function runOfflineStrangerRoomChecks(page: Page) {
  await page.getByRole("tab", { name: /Stranger Rooms/u }).click();
  const flow = page.getByTestId("stranger-room-flow");
  await expect(flow.getByTestId("step4-locked-hint")).toBeVisible();

  await flow.getByLabel("Stranger @Handle").fill("@stranger_sam");
  await flow.getByLabel(/What They Actually Wrote/u).fill("Shipping a local-first writing tool.");
  await flow.getByRole("checkbox", { name: /Step 2 complete/u }).click();
  await flow.getByRole("checkbox", { name: /Step 3 complete/u }).click();
  await expect(flow.getByTestId("step4-locked-hint")).toBeHidden();

  await flow.getByRole("button", { name: /Insert.*What are you building/u }).click();
  await flow.getByLabel(/Your Standalone Reply/u).fill("Thanks!");
  await flow.getByRole("button", { name: "Log Stranger-Room Reply" }).click();
  await expect(flow.getByText(/Fix flagged generic slop/u)).toBeVisible();

  await flow
    .getByLabel(/Your Standalone Reply/u)
    .fill("What are you building first for your local-first writing tool?");
  await flow.getByRole("button", { name: "Log Stranger-Room Reply" }).click();
  await expect(flow.getByText(/Logged Stranger-Room reply to @stranger_sam/u)).toBeVisible();
}

async function runOfflineWhyTriageAndCrmChecks(page: Page) {
  await page.getByRole("tab", { name: /Why\?.*Inbox/u }).click();
  const sprint = page.getByTestId("why-reply-sprint-card");
  await sprint.getByLabel("Commenter @Handle").fill("@stranger_sam");
  await sprint.getByLabel("Their Comment").fill("Nice chart, we saw this too.");
  await sprint.getByRole("checkbox", { name: /Mutual follower \(4x priority/u }).click();
  await sprint.getByRole("button", { name: "Add to Priority Queue" }).click();
  await expect(sprint.getByTestId("mutual-priority-badge")).toContainText("4x Mutual");
  await sprint.getByRole("button", { name: /Answer with/u }).click();

  const composer = page.getByTestId("why-reply-composer");
  await composer.getByRole("button", { name: "Why?" }).click();
  await composer.getByRole("button", { name: "Log Human Reply" }).click();
  await expect(composer.getByText(/Logged human reply to @stranger_sam/u)).toBeVisible();
  await expect(page.getByTestId("radar-guardrail-bar")).toContainText("3 / 80");

  const triage = page.getByTestId("critic-triage-card");
  await triage.getByLabel("Critic @Handle").fill("@precise_reader");
  await triage
    .getByLabel("Critical / Negative Comment")
    .fill("Actually you forgot Germany in this dataset.");
  await triage.getByRole("button", { name: "Classify Critic" }).click();
  await triage.getByRole("button", { name: /Send Precise Objection to V2/u }).click();
  await expect(triage.getByText(/Sent precise objection to V2 backlog/u)).toBeVisible();
  await expect(page.getByTestId("radar-guardrail-bar")).toContainText("3 / 80");

  await triage.getByLabel("Critic @Handle").fill("@troll_01");
  await triage.getByLabel("Critical / Negative Comment").fill("trash");
  await triage.getByRole("checkbox", { name: /Mark abusive/u }).click();
  await triage.getByRole("button", { name: "Classify Critic" }).click();
  await triage.getByRole("button", { name: "Log Mute (Troll)" }).click();
  await expect(triage.getByText(/0 impact on your 80\/day reply cap/u)).toBeVisible();
  await expect(page.getByTestId("radar-guardrail-bar")).toContainText("3 / 80");

  const crm = page.getByTestId("audience-crm-card");
  await crm.getByLabel("Person @Handle").fill("@regular_sam");
  await crm.getByLabel("What They Are Building").fill("Open-source SQLite explorer");
  await crm.getByRole("button", { name: "Save to Audience CRM" }).click();
  await expect(crm.getByText(/Saved @regular_sam to your Audience CRM/u)).toBeVisible();
  await expect(crm.getByTestId("audience-crm-list")).toContainText("@stranger_sam");
  await crm.getByRole("button", { name: "Log Zero-Pitch Check-In" }).first().click();
  await expect(crm.getByTestId("weekly-regulars-progress")).toContainText("1 / 3 this week");
}

async function runMockedXApiRadarFlow(page: Page, webUrl: string, seenPaths: readonly string[]) {
  await page.goto(`${webUrl}/radar`);
  await expect(page.getByRole("heading", { level: 1, name: "Radar & Rooms" })).toBeVisible();
  await expect(page.getByTestId("radar-xapi-mode")).toContainText("X API ON");

  const radar = page.getByTestId("moving-train-xapi-radar");
  await radar.getByRole("button", { name: "Preview 1-Call Estimate" }).click();
  await expect(radar.getByTestId("moving-train-estimate")).toContainText("1 billable call");
  expect(seenPaths).toHaveLength(0);

  await radar.getByRole("button", { name: "Fetch <2h Climbing Trains" }).click();
  const results = radar.getByTestId("moving-train-results");
  await expect(results).toContainText("$12 coffee experiment");
  await expect(results).not.toContainText("Old viral station post");
  expect(seenPaths).toHaveLength(1);

  await results.getByRole("button", { name: "Load into Coach" }).click();
  await expect(page.getByTestId("quote-coach-card").getByLabel("Source X Post URL")).toHaveValue(
    /train-fresh-1/u,
  );

  await page.getByRole("tab", { name: /Why\?.*Inbox/u }).click();
  const syncBar = page.getByTestId("xapi-replies-sync-bar");
  await syncBar.getByLabel(/Post URL or Conversation ID/u).fill("2134111191274328459");
  await syncBar.getByRole("button", { name: "Fetch Replies" }).click();
  await expect(syncBar).toContainText("Fetched 2 replies");
  expect(seenPaths).toHaveLength(2);
}

async function runOfflineRadarFlow(page: Page, webUrl: string, seenPaths: readonly string[]) {
  await page.goto(`${webUrl}/radar`);
  await expect(page.getByRole("heading", { level: 1, name: "Radar & Rooms" })).toBeVisible();
  await page.getByRole("switch", { name: "X API Master Toggle" }).click();
  await expect(page.getByTestId("radar-xapi-mode")).toContainText("X API OFF · Local Mode");
  await expect(page.getByRole("button", { name: /auto-reply|auto-post/iu })).toHaveCount(0);

  await runOfflineMovingTrainChecks(page);
  await runOfflineStrangerRoomChecks(page);
  await runOfflineWhyTriageAndCrmChecks(page);

  await page.reload();
  await expect(page.getByTestId("first-20-count")).toContainText("1 / 20");
  await expect(page.getByTestId("radar-guardrail-bar")).toContainText("3 / 80");
  await page.getByRole("tab", { name: /Why\?.*Inbox/u }).click();
  await expect(page.getByTestId("weekly-regulars-progress")).toContainText("1 / 3 this week");
  await expect(page.getByTestId("daily-5-targets-card")).toContainText("@regular_sam");
  expect(seenPaths).toHaveLength(0);
}

test.describe("Workspace 3 (Radar & Rooms) E2E", () => {
  test("completes Moving-Train, Stranger Rooms, Why? Inbox, Triage & CRM 100% offline", async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined) {
      throw new Error("Playwright baseURL must be configured");
    }
    const stack = await startIsolatedXApiStack(baseURL);
    try {
      await enableFullCockpitMode(page);
      const errors = trackPageErrors(page);
      await runOfflineRadarFlow(page, stack.webUrl, stack.seenPaths);
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });

  test("runs manual X API ON <2h moving-train radar (rejecting >2h stations) and reply sync", async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined) {
      throw new Error("Playwright baseURL must be configured");
    }
    const stack = await startIsolatedXApiStack(baseURL);
    try {
      await enableFullCockpitMode(page);
      const errors = trackPageErrors(page);
      await runMockedXApiRadarFlow(page, stack.webUrl, stack.seenPaths);
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
