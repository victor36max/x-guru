import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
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

function readPostId(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "post" in payload &&
    typeof payload.post === "object" &&
    payload.post !== null &&
    "id" in payload.post &&
    typeof payload.post.id === "string"
  ) {
    return payload.post.id;
  }
  throw new Error("Expected post.id in response");
}

function readConfirmationToken(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "humanConfirmationToken" in payload &&
    typeof payload.humanConfirmationToken === "string"
  ) {
    return payload.humanConfirmationToken;
  }
  throw new Error("Expected humanConfirmationToken in response");
}

async function publishOneSeedPost(
  request: APIRequestContext,
  serverUrl: string,
  body: string,
): Promise<string> {
  const created = await request.post(`${serverUrl}/api/posts`, { data: { body, shape: "list" } });
  expect(created.status()).toBe(201);
  const postId = readPostId(await created.json());
  const gated = await request.post(`${serverUrl}/api/posts/${postId}/gate`, {
    data: {
      strangerLegible: true,
      stopForLineOne: true,
      clearSendability: true,
      onlyIKnowDetail: true,
      stayAndAnswerTwoHours: true,
      readAloudConfirmed: true,
    },
  });
  expect(gated.status()).toBe(200);
  const token = readConfirmationToken(await gated.json());
  const published = await request.post(`${serverUrl}/api/posts/${postId}/publish`, {
    data: {
      gatePassed: true,
      readAloudConfirmed: true,
      humanConfirmationToken: token,
      confirmLocalPublishWhenOffline: true,
    },
  });
  expect(published.status()).toBe(200);
  return postId;
}

async function seedPublishedPostsForAuditionAndBreakout(
  request: APIRequestContext,
  serverUrl: string,
) {
  await request.put(`${serverUrl}/api/xapi/toggle`, { data: { enabled: false } });
  const id1 = await publishOneSeedPost(
    request,
    serverUrl,
    "Baseline post 1: measuring SQLite WAL latency on laptop.",
  );
  const id2 = await publishOneSeedPost(
    request,
    serverUrl,
    "Baseline post 2: why 5 hooks beat 1 clever line.",
  );
  const id3 = await publishOneSeedPost(
    request,
    serverUrl,
    "Breakout original post: 10 real lessons from shipping 30 days in public.",
  );
  await request.put(`${serverUrl}/api/xapi/toggle`, { data: { enabled: true } });
  await request.patch(`${serverUrl}/api/posts/${id1}`, {
    data: { seriesName: "Local-First Series" },
  });
  await request.patch(`${serverUrl}/api/posts/${id1}/metrics`, { data: { views: 80, likes: 4 } });
  await request.patch(`${serverUrl}/api/posts/${id2}/metrics`, { data: { views: 100, likes: 5 } });
  await request.patch(`${serverUrl}/api/posts/${id3}/metrics`, { data: { views: 150, likes: 12 } });
}

async function runSprintAndLogAssertions(page: Page) {
  await page.getByRole("checkbox", { name: /10m — Read your three topics/u }).click();
  await expect(page.getByText(/1 \/ 6 slots · 10 \/ 60m/u)).toBeVisible();

  await page.getByRole("tab", { name: "3h Scaler" }).click();
  const allocator = page.getByTestId("volume-scaling-allocator");
  await expect(allocator).toContainText("180 min total");
  await expect(allocator).toContainText("Do not make posts longer");
  await page.getByRole("tab", { name: "60m Sprint" }).click();

  await page.getByRole("checkbox", { name: /Block 1/u }).click();
  await page.getByRole("checkbox", { name: /Block 2/u }).click();
  await page.getByRole("checkbox", { name: /Block 3/u }).click();
  await expect(page.getByTestId("sprint-wrapup-screen")).toBeVisible();
  await page.getByRole("checkbox", { name: /Confirmed: 60 minutes done/u }).click();

  const logCard = page.getByTestId("daily-log-card");
  await logCard.getByLabel("Followers Snapshot").fill("74");
  await logCard
    .getByLabel("One Strange Thing")
    .fill("Short concrete screenshot beat long thread 4x.");
  await logCard.getByRole("button", { name: /Save 5-Min Daily Log/u }).click();
  await expect(logCard.getByText(/5-minute daily log saved/u)).toBeVisible();

  await page.getByLabel("Line for tomorrow").fill("Why WAL mode solved multi-worktree locks");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Why WAL mode solved multi-worktree locks")).toBeVisible();
}

async function runQuestAndGuardrailsAssertions(page: Page) {
  const spotlight = page.getByTestId("active-quest-spotlight");
  await expect(spotlight).toContainText("Day 1 of 30");
  await spotlight.getByRole("button", { name: "Complete Day 1" }).click();
  await expect(spotlight).toContainText("Day 2 of 30");

  await page.getByRole("tab", { name: "D22–30 · Ride" }).click();
  await expect(page.getByTestId("quest-day-row-26")).toContainText("Creator Studio");
  await expect(page.getByTestId("quest-day-row-30")).toContainText("Real-Numbers");

  const focusGuard = page.getByTestId("month-focus-guard");
  await focusGuard.getByRole("radio", { name: /Month 3/u }).click();
  await focusGuard.getByRole("button", { name: "Log Side Project" }).click();
  await expect(focusGuard).toContainText("Don't Start a Podcast");

  const audition = page.getByTestId("audition-hud-card");
  await expect(audition.getByTestId("concurrent-auditions-switcher")).toBeVisible();
  await expect(audition).toContainText("80 / 200");
  await audition.getByLabel("Manual 2-hour view count").fill("800");
  await audition.getByRole("button", { name: "Log Views" }).click();
  await expect(page.getByTestId("breakout-v2-banner")).toContainText("Median Breakout");

  const replyCard = page.getByTestId("reply-cap-pace-card");
  await replyCard.getByRole("button", { name: /Log offline reply/u }).click();
  await replyCard.getByLabel("Target @handle").fill("@fellow_builder");
  await replyCard.getByLabel("Reply text (logged locally)").fill("What are you building?");
  await replyCard.getByRole("button", { name: "Log Reply" }).click();
  await expect(replyCard).toContainText("1 / 80");
}

async function runIsolatedTodayFlow(
  page: Page,
  request: APIRequestContext,
  stack: Awaited<ReturnType<typeof startIsolatedXApiStack>>,
) {
  await request.patch(`${stack.serverUrl}/api/profile`, {
    data: {
      handle: "today_e2e",
      followerCount: 67,
      offlineAnchor: "Close X after 60m and play with the kids.",
    },
  });
  await seedPublishedPostsForAuditionAndBreakout(request, stack.serverUrl);

  await page.goto(`${stack.webUrl}/`);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");
  await expect(page.getByTestId("xapi-master-pill")).toContainText("0 calls today");

  await runSprintAndLogAssertions(page);
  await runQuestAndGuardrailsAssertions(page);

  await page.reload();
  await expect(page.getByTestId("sprint-wrapup-screen")).toBeVisible();
  await expect(page.getByTestId("active-quest-spotlight")).toContainText("Day 2 of 30");
  await expect(page.getByTestId("reply-cap-pace-card")).toContainText("1 / 80");
  await expect(page.getByText("Why WAL mode solved multi-worktree locks")).toBeVisible();
  expect(stack.seenPaths).toHaveLength(0);

  await page.getByRole("switch", { name: "X API Master Toggle" }).click();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API OFF · Local Mode");

  await page.getByRole("switch", { name: "X API Master Toggle" }).click();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");
}

test.describe("Workspace 1 (Today) full E2E", () => {
  test("runs 60-min sprint, 30-day quest, daily log, audition HUD, breakout V2, reply cap, and persists across reload (X API OFF & ON)", async ({
    page,
    request,
    baseURL,
  }) => {
    expect(baseURL, "Playwright baseURL must be configured").toBeTruthy();
    if (baseURL === undefined) {
      throw new Error("Playwright baseURL must be configured");
    }
    const stack = await startIsolatedXApiStack(baseURL);
    try {
      await enableFullCockpitMode(page);
      const errors = trackPageErrors(page);
      await runIsolatedTodayFlow(page, request, stack);
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
