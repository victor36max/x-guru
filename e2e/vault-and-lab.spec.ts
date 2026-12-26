import { type Page, expect, test } from "@playwright/test";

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

async function runVaultInterviewAndStoryE2e(page: Page) {
  await page.goto("/vault");
  await expect(page.getByRole("heading", { level: 1, name: "Vault" })).toBeVisible();
  await expect(page.getByTestId("xapi-master-pill")).toContainText("X API OFF · Local Mode");

  await page.getByLabel(/Session Title/u).fill("E2E Life Interview");
  await page.getByRole("button", { name: /Start Interview Session/u }).click();
  await expect(page.getByText(/Started session "E2E Life Interview"/u)).toBeVisible();

  await page
    .getByLabel(/Rough \/ Bilingual Answer or Follow-Up Question/u)
    .fill("Paid $4,200 in March 2024 for a landing page that brought 0 signups.");
  await page.getByRole("button", { name: /Sharpen to Plain English/u }).click();
  await expect(page.getByTestId("bilingual-clean-preview")).toBeVisible();

  await page.getByRole("button", { name: /Append Turn/u }).click();
  await expect(page.getByText(/Turn appended to interview transcript/u)).toBeVisible();

  await page
    .getByRole("button", { name: /Extract to Story Bank/u })
    .first()
    .click();
  await expect(page.getByText(/Extracted .* into Personal Story Bank/u)).toBeVisible();

  await page.getByRole("tab", { name: /Story Bank/u }).click();
  await expect(page.getByTestId("story-bank-list")).toBeVisible();
}

async function runVaultTopicsProfileAndMatrixE2e(page: Page) {
  await page.getByRole("tab", { name: /3-Topic Lock & Profile/u }).click();
  await page.getByRole("button", { name: /Fill Money \/ Love \/ Arguing Helper/u }).click();
  await page.getByRole("button", { name: /Lock Topic Pillars/u }).click();
  await expect(page.getByText(/Locked 3 active topic pillar/u)).toBeVisible();

  await page.getByRole("button", { name: /Run 2-Second Profile Scan/u }).click();
  await expect(page.getByText(/Scanner verified:/u)).toBeVisible();

  await page.getByRole("tab", { name: /3×10 Matrix/u }).click();
  await expect(page.getByText(/Day 46 Patience Anchor \(Ch 10\)/u)).toBeVisible();
  await expect(page.getByTestId("cover-topics-winner-banner")).toBeVisible();
}

async function runLabBatchesAndFunnelsE2e(page: Page) {
  await page.goto("/lab");
  await expect(page.getByRole("heading", { level: 1, name: "Lab" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Binomial probability of at least one 100K-view hit/u }),
  ).toBeVisible();

  const csvRows = [
    "Post id,Date,Post text,Impressions,Likes,Engagements,Bookmarks,Replies,Reposts,New follows",
    'e2e-1,2026-12-20,"Built SQLite WAL in 48 hours and cut latency 90%.",1420,42,110,18,9,5,6',
    'e2e-2,2026-12-21,"Why 70% of posts stay quiet even on healthy accounts.",890,26,74,14,6,3,4',
  ].join("\n");
  await page.getByLabel(/X Analytics CSV Text/u).fill(csvRows);
  await page.getByRole("button", { name: /Import CSV to Lab/u }).click();
  await expect(page.getByText(/Imported 2 new/u)).toBeVisible();

  await page.getByRole("button", { name: /Open Batch #1 Retro/u }).click();
  await page.getByRole("button", { name: /Generate & Copy Reading Your Numbers Prompt/u }).click();
  await expect(page.getByTestId("reading-numbers-prompt-output")).toBeVisible();
  await page.getByRole("button", { name: /Close Batch 1 Retro/u }).click();

  await page.getByRole("tab", { name: /Funnels & Split/u }).click();
  await expect(page.getByText(/Distribution vs\. Utility \(Bookmark\) Split/u)).toBeVisible();
  await expect(page.getByText(/Reach vs\. Conversion Dual-Engine Funnel/u)).toBeVisible();
}

async function runLabStallRepairAndHealthE2e(page: Page) {
  await page.getByRole("tab", { name: /Stall, Repair & Retry/u }).click();
  await page.getByRole("button", { name: /Evaluate Stall Diagnosis/u }).click();
  await expect(page.getByTestId("stall-diagnosis-result")).toBeVisible();

  await page.getByRole("button", { name: /Start 10-Post Experiment/u }).click();
  await expect(page.getByTestId("active-experiment-lock")).toBeVisible();
  await page.getByLabel("Count Post Toward Experiment").fill("e2e-post-1");
  await page.getByRole("button", { name: /Log Post \(\+1\)/u }).click();
  await expect(page.getByText(/Logged post \(1 \/ 10\)/u)).toBeVisible();

  await page.getByRole("button", { name: /^Abort Experiment$/u }).click();
  await page.getByRole("button", { name: /Confirm Abort Experiment/u }).click();
  await expect(page.getByTestId("active-experiment-lock")).toBeHidden();

  await page.getByRole("tab", { name: /Health & Shadowban/u }).click();
  await page.getByRole("checkbox", { name: /Phone\/email verification offered at login/u }).click();
  await expect(page.getByTestId("shadowban-critical-warning")).toBeVisible();
  await page.getByRole("button", { name: /Save Health & Shadowban Audit/u }).click();
  await expect(page.getByText(/Saved weekly health audit/u)).toBeVisible();
}

async function runLabMonetizationE2e(page: Page) {
  await page.getByRole("tab", { name: /Monetization & Runway/u }).click();
  await expect(page.getByTestId("ninety-day-runway-card")).toBeVisible();
  await expect(page.getByTestId("day-zero-paperwork-card")).toBeVisible();
  await expect(page.getByTestId("creator-studio-collapsible-trigger")).toBeVisible();

  await page.getByLabel("Destination URL").fill("https://gosupersonic.sh/e2e-funnel");
  await page.getByLabel("UTM Campaign").fill("e2e-pinned-intro");
  await page.getByLabel("Clicks").fill("42");
  await page.getByLabel("Signups").fill("9");
  await page.getByLabel("Revenue ($)").fill("99");
  await page.getByRole("button", { name: /^Log Conversion$/u }).click();
  await expect(page.getByText(/Logged off-platform UTM\/conversion entry/u)).toBeVisible();
  await expect(page.getByTestId("conversions-list")).toContainText("e2e-pinned-intro");
}

test.describe("Workspaces 4 & 5 (Vault + Lab) offline E2E", () => {
  test("exercises Vault and Lab end-to-end with SQLite persistence and zero errors", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await runVaultInterviewAndStoryE2e(page);
    await runVaultTopicsProfileAndMatrixE2e(page);
    await runLabBatchesAndFunnelsE2e(page);
    await runLabStallRepairAndHealthE2e(page);
    await runLabMonetizationE2e(page);
    expect(errors.consoleErrors).toStrictEqual([]);
    expect(errors.pageErrors).toStrictEqual([]);
  });
});
