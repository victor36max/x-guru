import { readFileSync } from "node:fs";
import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { readPngDimensions } from "../packages/charts/src/contrast";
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

async function publishSeedPost(
  request: APIRequestContext,
  serverUrl: string,
  body: string,
  offline: boolean,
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
      confirmLocalPublishWhenOffline: offline,
    },
  });
  expect(published.status()).toBe(200);
  return postId;
}

async function seedBreakoutWithXPostId(request: APIRequestContext, serverUrl: string) {
  await request.put(`${serverUrl}/api/xapi/toggle`, { data: { enabled: false } });
  const id1 = await publishSeedPost(request, serverUrl, "Baseline local SQLite note #1.", true);
  const id2 = await publishSeedPost(request, serverUrl, "Baseline local SQLite note #2.", true);
  const toggleOn = await request.put(`${serverUrl}/api/xapi/toggle`, { data: { enabled: true } });
  expect(toggleOn.status()).toBe(200);
  const id3 = await publishSeedPost(
    request,
    serverUrl,
    "How cooked is your local dev setup? 2x2 matrix of builder tools.",
    false,
  );
  const toggleOff = await request.put(`${serverUrl}/api/xapi/toggle`, { data: { enabled: false } });
  expect(toggleOff.status()).toBe(200);
  await request.patch(`${serverUrl}/api/posts/${id1}/metrics`, { data: { views: 80, likes: 4 } });
  await request.patch(`${serverUrl}/api/posts/${id2}/metrics`, { data: { views: 100, likes: 5 } });
  await request.patch(`${serverUrl}/api/posts/${id3}/metrics`, {
    data: { views: 900, likes: 45, replies: 24, bookmarks: 38 },
  });
}

async function verifyVisualCanvasAndPngExport(page: Page) {
  await page.goto("/studio");
  await expect(page.getByRole("heading", { level: 1, name: "Studio" })).toBeVisible();

  await page.getByRole("tab", { name: /Visual Canvas \(2000px\)/u }).click();
  await expect(page.getByTestId("visual-canvas-section")).toBeVisible();
  await expect(page.getByTestId("ios-mobile-preview-frame")).toBeVisible();

  await page.getByLabel("Chart Title").fill("Solo Builder Stack Matrix");
  await page.getByTestId("quadrant-pin-p-1").focus();
  await page.keyboard.press("ArrowRight");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Export 2,000×2,000px PNG/u }).click(),
  ]);
  const downloadedPath = await download.path();
  expect(downloadedPath).toBeTruthy();
  if (downloadedPath === null) {
    throw new Error("Expected browser download path for exported PNG");
  }
  const pngBytes = new Uint8Array(readFileSync(downloadedPath));
  expect(readPngDimensions(pngBytes)).toStrictEqual({ width: 2000, height: 2000 });
  await expect(page.getByTestId("visual-export-status")).toContainText("2000×2000px");

  await page.getByRole("button", { name: "Save to Studio DB" }).click();
  await expect(page.getByTestId("visual-export-status")).toContainText("Saved visual asset");
}

async function verifyVisualQaAndStoryPipeline(page: Page) {
  await page.getByRole("checkbox", { name: /4\. 1-to-1 sendable/u }).click();
  await expect(page.getByTestId("viral-format-score-badge")).toContainText("5 / 5");
  await expect(page.getByTestId("visual-dedup-warning")).toBeVisible();
  await page.getByRole("checkbox", { name: /Video shows real change over time/u }).click();
  await expect(page.getByTestId("video-change-over-time-card")).toContainText("Warning (Ch 18)");

  await expect(page.getByTestId("carousel-qa-badge")).toContainText("Missing Slide(s): 2");
  await page.getByRole("button", { name: /Add Current Canvas as Next Slide/u }).click();
  await expect(page.getByTestId("carousel-qa-badge")).toContainText("Complete (2/2)");

  await page.getByRole("tab", { name: /Story -> Series \(9-Step\)/u }).click();
  await expect(page.getByTestId("story-series-wizard")).toBeVisible();
  await expect(page.getByTestId("story-series-progress")).toContainText("9 / 9 ready");
  await page.getByRole("button", { name: /^9\./u }).click();
  await page.getByRole("button", { name: /Send Story-to-Series Draft to Composer/u }).click();
  await expect(page.getByLabel("Main Post Copy")).toContainText("41 whiteboards");
}

async function verifyV2StudioOfflineAndLiveSync(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/studio`);
  await expect(page.getByTestId("v2-breakout-banner")).toBeVisible();
  await page.getByRole("button", { name: /Open V2 Same-Day Studio/u }).click();
  await expect(page.getByTestId("v2-studio-section")).toBeVisible();
  await expect(page.getByTestId("v2-elapsed-countdown")).toContainText("since V1");

  await page.getByRole("button", { name: "Load Sample Replies" }).click();
  await page.getByRole("button", { name: "Mine Gaps & Objections" }).click();
  await expect(page.getByTestId("v2-mined-clusters")).toBeVisible();
  await expect(page.getByTestId("v2-mine-status")).toContainText('"you forgot" gaps');

  await page.getByRole("switch", { name: "X API Master Toggle" }).click();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");
  await page.getByRole("button", { name: /Sync Live Replies from X/u }).click();
  await expect(page.getByLabel(/V1 Replies to Group Locally/u)).toContainText("SQLite migration");

  await page.getByRole("button", { name: "Draft V2 in Composer" }).first().click();
  await expect(page.getByLabel("Main Post Copy")).toContainText("Read every comment");
}

async function verifyMultiplierAndAskAgentDrawer(page: Page) {
  await page.getByRole("tab", { name: /1-to-5 Multiplier/u }).click();
  await expect(page.getByTestId("multiplier-section")).toBeVisible();
  await page
    .getByLabel(/Disagreement Harvester/u)
    .fill("SQLite breaks when two processes write at once.");
  await page.getByRole("button", { name: /Generate 5 Derivative Briefs/u }).click();
  await expect(page.getByTestId("multiplier-pivot-change_person")).toBeVisible();
  await expect(page.getByTestId("multiplier-pivot-answer_best_comment")).toBeVisible();

  await page.getByTestId("studio-ask-agent-btn").click();
  await expect(page.getByTestId("ask-agent-drawer")).toBeVisible();
  await page.getByRole("button", { name: "Close Ask Agent drawer" }).click();
}

async function verifyFieldGuideSlideTemplateAndExport(page: Page) {
  await page.getByRole("combobox", { name: /Visual Shape Template/u }).click();
  await page.getByRole("option", { name: "Field Guide Slide" }).click();
  await expect(page.getByTestId("field-guide-slide-editor")).toBeVisible();
  await expect(page.getByTestId("field-guide-rule-fields")).toBeVisible();

  await page.getByRole("combobox", { name: /Carousel Aspect Ratio/u }).click();
  await page.getByRole("option", { name: /4:5 Portrait Carousel/u }).click();
  await expect(page.getByRole("button", { name: /Export 1,600×2,000px PNG/u })).toBeVisible();

  const [fgDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Export 1,600×2,000px PNG/u }).click(),
  ]);
  const fgPath = await fgDownload.path();
  expect(fgPath).toBeTruthy();
  if (fgPath === null) {
    throw new Error("Expected browser download path for Field Guide PNG");
  }
  const fgBytes = new Uint8Array(readFileSync(fgPath));
  expect(readPngDimensions(fgBytes)).toStrictEqual({ width: 1600, height: 2000 });
  await expect(page.getByTestId("visual-export-status")).toContainText("1600×2000px");

  await page.getByRole("button", { name: "Save to Studio DB" }).click();
  await expect(page.getByTestId("visual-export-status")).toContainText("Saved visual asset");

  await page.getByRole("combobox", { name: /Slide Variant/u }).click();
  await page.getByRole("option", { name: /Cover Slide/u }).click();
  await expect(page.getByTestId("field-guide-cover-fields")).toBeVisible();
}

test.describe("Workspace 2b (Studio Visuals, Story->Series, V2, Multiplier & Ask Agent)", () => {
  test("exports verified 2000x2000 PNG in browser, audits QA cards, and runs 9-step wizard offline", async ({
    page,
  }) => {
    await enableFullCockpitMode(page);
    const errors = trackPageErrors(page);
    await verifyVisualCanvasAndPngExport(page);
    await verifyFieldGuideSlideTemplateAndExport(page);
    await verifyVisualQaAndStoryPipeline(page);
    expect(errors.consoleErrors).toStrictEqual([]);
    expect(errors.pageErrors).toStrictEqual([]);
  });

  test("runs V2 Breakout Studio (offline + X API ON reply sync), 1-to-5 Multiplier & Ask Agent", async ({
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
      await seedBreakoutWithXPostId(request, stack.serverUrl);
      const errors = trackPageErrors(page);
      await verifyV2StudioOfflineAndLiveSync(page, stack.webUrl);
      await verifyMultiplierAndAskAgentDrawer(page);
      expect(stack.seenPaths.some((p) => p.includes("/2/tweets/search/recent"))).toBe(true);
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
