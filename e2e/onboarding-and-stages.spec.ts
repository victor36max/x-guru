import { type Page, expect, test } from "@playwright/test";
import { startFreshUnsyncedStack } from "./onboarding-mock-harness";

function trackPageErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

async function verifyStage0FilteredCockpit(page: Page) {
  await expect(page.getByTestId("stage-mission-card")).toBeVisible();
  await expect(page.getByTestId("stage-mission-badge")).toContainText("Stage 0 · 0–99");
  await expect(page.getByTestId("mission-metric-followers")).toContainText("67");
  await expect(page.getByTestId("stage0-focused-today")).toBeVisible();
  await expect(page.getByTestId("focus-card-s0-profile-topics")).toBeVisible();
  await expect(page.getByTestId("focus-card-s0-four-line-intro")).toBeVisible();
  await expect(page.getByTestId("focus-card-s0-stranger-rooms")).toBeVisible();
  await expect(page.getByTestId("focus-card-s0-life-interviewer")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Workspaces" });
  await expect(nav.getByRole("link", { name: /Lab/u })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /Day-Zero Calibration/u })).toHaveCount(0);

  await nav.getByRole("link", { name: /Studio/u }).click();
  await expect(page.getByRole("tab", { name: /Composer & Linters/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /4-Line Intro/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /List Editor & Bilingual Cleaner/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Visual Canvas/u })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /V2 Breakout/u })).toHaveCount(0);

  await nav.getByRole("link", { name: /Radar & Rooms/u }).click();
  await expect(page.getByRole("tab", { name: /Stranger Rooms & Daily 5 Replies/u })).toBeVisible();
  await expect(page.getByTestId("daily-5-targets-card")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Moving-Train Quotes/u })).toHaveCount(0);

  await nav.getByRole("link", { name: /Vault/u }).click();
  await expect(page.getByRole("tab", { name: /3-Topic Lock & Profile/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Life Interview/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /3×10 Matrix/u })).toHaveCount(0);
}

async function verifyShowAllToggleAndStage3Unlock(page: Page) {
  const nav = page.getByRole("navigation", { name: "Workspaces" });
  await page.getByTestId("show-all-tools-switch").click();
  await expect(nav.getByRole("link", { name: /Lab/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /3×10 Matrix/u })).toBeVisible();

  await page.reload();
  await expect(nav.getByRole("link", { name: /Lab/u })).toBeVisible();

  await page.getByTestId("show-all-tools-switch").click();
  await expect(nav.getByRole("link", { name: /Lab/u })).toHaveCount(0);

  await nav.getByRole("link", { name: /Settings/u }).click();
  await page.getByLabel("X Handle").fill("stage3_creator");
  await page.getByRole("button", { name: /Save Profile & Anchor/u }).click();
  await expect(page.getByText(/Account profile and offline grounding anchor saved/u)).toBeVisible();

  await page.getByRole("tab", { name: /X API & Budget/u }).click();
  await expect(
    page.getByText(/Connected X API \(Mandatory, Read-Only, Credit-Safe\)/u),
  ).toBeVisible();
  await page.getByTestId("settings-sync-x-now-btn").click();
  await expect(page.getByText(/Synced @stage3_creator \(12,000 followers/u)).toBeVisible();

  await expect(page.getByTestId("stage-badge")).toContainText("Stage 3 · 10K+");
  await expect(nav.getByRole("link", { name: /Lab/u })).toBeVisible();
  await nav.getByRole("link", { name: /Lab/u }).click();
  await expect(page.getByRole("tab", { name: /Monetization & Runway/u })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Health & Shadowban/u })).toBeVisible();
}

test.describe("Mandatory Sync-First Onboarding Gate & Stage-Focused Progressive UI E2E", () => {
  test("gates unsynced boot, syncs 67-follower Stage 0 profile, filters rail/tabs, toggles Show all tools, and auto-unlocks Stage 3 on 12,000-follower sync", async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined) throw new Error("Playwright baseURL must be configured");
    const stack = await startFreshUnsyncedStack(baseURL);
    const errors = trackPageErrors(page);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${stack.webUrl}/`);

      await expect(page.getByTestId("onboarding-gate")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Workspaces" })).toHaveCount(0);

      await page.getByRole("textbox", { name: "X API Bearer Token" }).fill("e2e-stage-token-12345");
      await page.getByLabel("Your X @handle").fill("@stage0_creator");
      await page.getByTestId("onboarding-sync-btn").click();

      const snapshot = page.getByTestId("onboarding-synced-snapshot");
      await expect(snapshot).toBeVisible();
      await expect(snapshot).toContainText("@stage0_creator");
      await expect(snapshot).toContainText("67");
      await expect(snapshot).toContainText("137");
      await expect(page.getByTestId("onboarding-stage-diagnosis")).toContainText("Stage 0 · 0–99");

      await page.getByTestId("onboarding-continue-step2-btn").click();
      await expect(page.getByTestId("onboarding-step2-panel")).toBeVisible();
      await page.getByTestId("onboarding-enter-cockpit-btn").click();

      await verifyStage0FilteredCockpit(page);
      await verifyShowAllToggleAndStage3Unlock(page);

      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
