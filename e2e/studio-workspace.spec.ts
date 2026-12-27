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

async function runHookLabAndPromote(page: Page) {
  await page.getByRole("tab", { name: /5-Hook Lab & 40 Starters/u }).click();
  await expect(page.getByTestId("five-hook-drawer")).toBeVisible();

  await page.getByLabel("Hook Candidate 1").fill("Here is something I noticed about local SQLite.");
  await page.getByLabel("Hook Candidate 2").fill("Stop scrolling and read this database post.");
  await page.getByLabel("Hook Candidate 3").fill("Why WAL checkpoints bend disk growth.");
  await page
    .getByLabel("Hook Candidate 4")
    .fill("Your SQLite WAL file grew to 12GB because one cursor stayed open for 4 hours.");
  await page
    .getByLabel("Hook Candidate 5")
    .fill("You lose 12GB of disk to one forgotten read cursor every Friday.");
  await expect(page.getByTestId("hook-count-badge")).toContainText("5 / 5");

  await page
    .getByRole("button", { name: /Use as Line 1/u })
    .nth(3)
    .click();
  await expect(page.getByLabel("Main Post Copy")).toContainText("12GB");
}

async function runOfflineWriteHookGateShipFlow(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/studio`);
  await expect(page.getByRole("heading", { level: 1, name: "Studio" })).toBeVisible();

  await page
    .getByLabel("Main Post Copy")
    .fill(
      "Excited to announce I debugged a 12GB SQLite WAL file!\n\nClose idle cursors every 60 seconds and watch disk usage drop 90%.\nhttps://example.com/sqlite-wal",
    );
  await expect(page.getByTestId("linter-stranger-card")).toContainText("F · Insider");
  await expect(page.getByTestId("link-split-alert")).toBeVisible();
  await page.getByRole("button", { name: /Split Link to Reply #1/u }).click();
  await expect(page.getByLabel(/Reply #1 Slot/u)).toHaveValue(
    /https:\/\/example\.com\/sqlite-wal/u,
  );

  await runHookLabAndPromote(page);

  await page.getByRole("button", { name: /Open 5-Check Publish Gate/u }).click();
  await expect(page.getByTestId("publish-gate-dialog")).toBeVisible();
  await expect(page.getByTestId("gate-numeric-qa-box")).toBeVisible();

  await page.getByLabel(/Someone will send this to/u).fill("their backend cofounder");
  await page.getByLabel(/…because/u).fill("they fought a 12GB SQLite lock last Tuesday");
  await page.getByRole("checkbox", { name: /I read this out loud once/u }).click();
  await page.getByRole("checkbox", { name: /I verified all/u }).click();

  await page.getByRole("button", { name: /Ship Now \(Copy \+ x\.com\/intent\)/u }).click();
  await expect(page.getByTestId("gate-offline-publish-pack")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open x\.com\/intent/u })).toBeVisible();
  await expect(page.getByRole("button", { name: /Copy Reply #1/u })).toBeVisible();
  await page.getByRole("button", { name: "Close publish gate" }).click();
}

async function runIntroListAndBilingualToolsFlow(page: Page) {
  await page.getByRole("tab", { name: /4-Line Intro \(10:00\)/u }).click();
  await page.getByLabel(/Line 1/u).fill("I'm 31");
  await page.getByLabel(/Line 2/u).fill("Systems engineer");
  await page
    .getByLabel(/Line 3/u)
    .fill("Rebuilding a local database at 4 am because cloud billing annoyed me");
  await page.getByLabel(/Line 4/u).fill("Looking for engineers who ship single-binary tools");
  await page.getByRole("button", { name: "Save Version" }).click();
  await expect(page.getByText(/Saved intro v1/u)).toBeVisible();

  await page.getByRole("tab", { name: /List Editor & Bilingual Cleaner/u }).click();
  await page
    .getByLabel(/Single Long-Post List Draft/u)
    .fill("6 SQLite habits #buildinpublic\n1. Enable WAL mode.\n2. Close read cursors.");
  await page.getByRole("button", { name: /Auto-Strip #Hashtags/u }).click();
  await expect(page.getByLabel(/Single Long-Post List Draft/u)).not.toHaveValue(/#buildinpublic/u);

  await page
    .getByLabel(/Rough Note or Bilingual Text/u)
    .fill("In today's fast-paced world, let's dive into why i spent $12 on coffee #growth 🚀");
  await page.getByRole("button", { name: /Sharpen Locally/u }).click();
  await expect(page.getByTestId("bilingual-word-diff")).toBeVisible();
  await page.getByRole("button", { name: /Apply Cleaned Copy to Composer/u }).click();
  await expect(page.getByLabel("Main Post Copy")).toHaveValue(/spent \$12 on coffee/u);
}

async function runLiveXApiPublishFlow(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/studio`);
  await expect(page.getByRole("heading", { level: 1, name: "Studio" })).toBeVisible();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");

  await page
    .getByLabel("Main Post Copy")
    .fill("You ship faster when you keep one local SQLite database per laptop.");
  await page
    .getByLabel(/Reply #1 Slot/u)
    .fill("Which local database has saved you the most hours?");

  await page.getByRole("button", { name: /Open 5-Check Publish Gate/u }).click();
  await page.getByLabel(/Someone will send this to/u).fill("their engineering lead");
  await page.getByLabel(/…because/u).fill("they are replacing cloud staging with local SQLite");
  await page
    .getByRole("checkbox", { name: /Is there one detail in it that only I could know/u })
    .click();
  await page.getByRole("checkbox", { name: /Can I stay for a while and answer people/u }).click();
  await page.getByRole("checkbox", { name: /I read this out loud once/u }).click();

  await page.getByRole("button", { name: /Confirm & Publish to X \(2 Calls\)/u }).click();
  await expect(page.getByTestId("gate-live-publish-result")).toBeVisible();
  await expect(page.getByTestId("gate-live-publish-result")).toContainText("tw-e2e-1");
  await expect(page.getByTestId("gate-live-publish-result")).toContainText("tw-e2e-2");
}

test.describe("Workspace 2a (Studio) E2E", () => {
  test("completes write -> 5-hook lab -> 5-check gate -> copy/x.com/intent + Studio tools offline", async ({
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
      await request.put(`${stack.serverUrl}/api/xapi/toggle`, { data: { enabled: false } });
      await runOfflineWriteHookGateShipFlow(page, stack.webUrl);
      await runIntroListAndBilingualToolsFlow(page);
      await expect(page.getByTestId("xapi-master-pill")).toContainText("X API OFF · Local Mode");
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });

  test("publishes confirmed Main Post + Reply #1 with X API ON via mocked upstream", async ({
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
      await runLiveXApiPublishFlow(page, stack.webUrl);
      expect(stack.seenPaths.filter((p) => p.endsWith("/2/tweets"))).toHaveLength(2);
      expect(stack.postedBodies).toHaveLength(2);
      const statusRes = await fetch(`${stack.serverUrl}/api/xapi/status`);
      const statusJson: unknown = await statusRes.json();
      expect(statusJson).toMatchObject({ xApiEnabled: true, usageToday: { totalCalls: 2 } });
      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
