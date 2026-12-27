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

async function verifySettingsPersistence(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/`);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await page.getByRole("button", { name: "Open command palette" }).click();
  await page.getByText("X API, AI Providers, 2h Windows").click();
  await expect(page).toHaveURL(/\/settings$/u);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();

  await page.getByLabel(/Offline Grounding Anchor/u).fill("Close X after 60m and walk outside.");
  await page.getByRole("button", { name: /Save Profile & Anchor/u }).click();
  await expect(page.getByText(/Account profile and offline grounding anchor saved/u)).toBeVisible();

  await page.getByRole("tab", { name: /2h Availability Windows/u }).click();
  await page.getByLabel("Window Label").fill("Deep Focus Window");
  await page.getByLabel("Start Time").fill("10:00");
  await page.getByRole("button", { name: /Add 2h Window/u }).click();
  await page.getByRole("button", { name: /Save Availability Windows/u }).click();
  await expect(page.getByText(/2-Hour Availability Windows saved/u)).toBeVisible();

  await page.getByRole("tab", { name: /X API & Budget/u }).click();
  await expect(page.getByText(/ON — Manual Sync enabled/u)).toBeVisible();
  await page.getByLabel(/X API Bearer Token/u).fill("local-e2e-bearer-9999");
  await page.getByRole("button", { name: /Save X API Credentials/u }).click();
  await expect(page.getByText(/credentials saved locally with 0600/u)).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/settings\?tab=xapi$/u);
  await page.getByRole("tab", { name: /Account & Anchor/u }).click();
  await expect(page.getByLabel(/Offline Grounding Anchor/u)).toHaveValue(
    "Close X after 60m and walk outside.",
  );
  await page.getByRole("tab", { name: /2h Availability Windows/u }).click();
  await expect(page.getByText("Deep Focus Window")).toBeVisible();
}

async function completeCalibrationSteps2To4(page: Page) {
  await expect(page.getByTestId("sf-audit-list")).toBeVisible();
  await expect(page.getByTestId("sf-s-count")).toHaveText("1");
  await expect(page.getByTestId("sf-f-count")).toHaveText("1");

  await page.getByRole("button", { name: /Continue to Profile Match/u }).click();
  await expect(page.getByTestId("premium-readiness-box")).toBeVisible();
  await page.getByRole("button", { name: /Verify with Profile Scanner/u }).click();

  await page.getByRole("button", { name: /Continue to 5-Number Health Check/u }).click();
  await page.getByLabel(/2\. Median Views per Post/u).fill("180");
  await page.getByRole("button", { name: /Run 5-Number Health Check/u }).click();
  await expect(page.getByTestId("health-report-box")).toBeVisible();

  await page.getByRole("button", { name: /Complete Calibration & Start Day 1/u }).click();
  await expect(page).toHaveURL(/\/$/u);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

async function runOfflineCalibrationFlow(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/calibration`);
  await expect(page.getByRole("heading", { level: 1, name: "Day-Zero Calibration" })).toBeVisible();
  await page.getByLabel("X Handle").fill("offline_builder");
  await page.getByLabel("Current Followers").fill("85");
  await page
    .getByLabel(/Current Bio/u)
    .fill("Sharing daily engineering experiments and benchmarks.");
  await page
    .getByLabel(/Paste up to 10 recent original posts/u)
    .fill(
      "Excited to share our v2 launch today!\n\nMy $12 coffee experiment taught me why 70% of posts stay quiet.",
    );
  await page.getByRole("button", { name: /Continue to S vs F Audit/u }).click();
  await completeCalibrationSteps2To4(page);
}

async function runMockedXApiCalibrationFlow(
  page: Page,
  webUrl: string,
  serverUrl: string,
  seenPaths: readonly string[],
) {
  await page.goto(`${webUrl}/calibration`);
  await expect(page.getByRole("heading", { level: 1, name: "Day-Zero Calibration" })).toBeVisible();
  await page.getByLabel("X Handle").fill("mock_creator");
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");

  await page.getByRole("button", { name: /Preview 2-Call Estimate/u }).click();
  await expect(page.getByTestId("xapi-estimate-preview")).toContainText("2 calls");
  expect(seenPaths).toHaveLength(0);

  await page.getByRole("button", { name: /Confirm & Import \(2 Calls\)/u }).click();
  await completeCalibrationSteps2To4(page);

  expect(seenPaths).toHaveLength(2);
  const statusRes = await fetch(`${serverUrl}/api/xapi/status`);
  const statusJson: unknown = await statusRes.json();
  expect(statusJson).toMatchObject({ xApiEnabled: true, usageToday: { totalCalls: 2 } });
}

test.describe("Day-Zero Calibration and Settings E2E", () => {
  test("persists Settings and completes Day-Zero Calibration 100% offline when X API toggled OFF", async ({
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
      await verifySettingsPersistence(page, stack.webUrl);
      await request.put(`${stack.serverUrl}/api/xapi/toggle`, { data: { enabled: false } });
      await runOfflineCalibrationFlow(page, stack.webUrl);
      await expect(page.getByTestId("xapi-master-pill")).toContainText("X API OFF · Local Mode");
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });

  test("completes Day-Zero Calibration with X API ON via mocked 2-call upstream", async ({
    page,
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
      await runMockedXApiCalibrationFlow(page, stack.webUrl, stack.serverUrl, stack.seenPaths);
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
