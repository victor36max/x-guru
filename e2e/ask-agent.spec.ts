import { type Page, expect, test } from "@playwright/test";
import { E2E_STAGED_DRAFT, startIsolatedAgentUiStack } from "./agent-mock-harness";
import { enableFullCockpitMode } from "./e2e-helpers";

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

async function verifyWorkspaceAskAgentTriggers(page: Page, webUrl: string) {
  await page.goto(`${webUrl}/vault`);
  await expect(page.getByTestId("start-interview-agent-btn")).toBeVisible();
  await expect(page.getByLabel("Turn Speaker")).toBeHidden();
  await page.getByRole("tab", { name: /3-Topic Lock & Profile/u }).click();
  await expect(page.getByTestId("vault-profile-ask-agent-btn")).toBeVisible();
  await expect(page.getByTestId("vault-topics-ask-agent-btn")).toBeVisible();
  await page.getByRole("tab", { name: /^Life Interview$/u }).click();
  await page.getByTestId("start-interview-agent-btn").click();
  await expect(page.getByTestId("ask-agent-drawer")).toBeVisible();
  await expect(page.getByTestId("ask-agent-drawer")).toContainText("Life Interview", {
    timeout: 10_000,
  });

  await page.goto(`${webUrl}/studio`);
  await page
    .getByLabel("Main Post Copy")
    .fill("Excited to announce I built my own workflow tool today.");
  await expect(page.getByTestId("stranger-ask-agent-fix-btn")).toBeVisible();
  await expect(page.getByTestId("chair-ask-agent-fix-btn")).toBeVisible();
  await page.getByRole("tab", { name: /List Editor & Bilingual Cleaner/u }).click();
  await expect(page.getByTestId("bilingual-ask-agent-btn")).toBeVisible();
  await page.getByRole("tab", { name: /V2 Breakout/u }).click();
  await expect(page.getByTestId("v2-ask-agent-btn")).toBeVisible();
  await expect(page.getByText(/Local Mode \(X API OFF\)/u)).toBeHidden();

  await page.goto(`${webUrl}/radar`);
  await expect(page.getByTestId("find-moving-trains-agent-btn")).toBeVisible();
  await expect(page.getByText(/Local Mode \(X API OFF\)/u)).toBeHidden();
  await page.getByRole("tab", { name: /Why\?.*Inbox, Triage & CRM/u }).click();
  await expect(page.getByTestId("why-sync-triage-agent-btn")).toBeVisible();

  await page.goto(`${webUrl}/lab`);
  await page.getByRole("tab", { name: /Stall, Repair & Retry/u }).click();
  await expect(page.getByTestId("lab-stall-ask-agent-btn")).toBeVisible();
  await expect(page.getByTestId("lab-repair-ask-agent-btn")).toBeVisible();
}

async function runDrawerStreamingAndStudioStage(page: Page, webUrl: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${webUrl}/`);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.keyboard.press("Control+j");
  await expect(page.getByTestId("ask-agent-drawer")).toBeVisible();
  await expect(page.getByTestId("ask-agent-drawer")).toContainText(
    "Agent never auto-posts, auto-replies, or auto-DMs.",
  );

  await page
    .getByTestId("ask-agent-input")
    .fill("Stage my VPS cost draft in Studio and open the publish gate.");
  await page.getByTestId("ask-agent-send-btn").click();

  await expect(page.getByTestId("agent-message-assistant").first()).toContainText(
    "Staged your editable draft in Studio",
    { timeout: 15_000 },
  );
  await expect(page.getByTestId("agent-tool-card-xguru_ui_stage_studio")).toBeVisible();
  await expect(page).toHaveURL(/\/studio$/u, { timeout: 10_000 });
  await expect(page.getByLabel("Main Post Copy")).toHaveValue(E2E_STAGED_DRAFT, {
    timeout: 10_000,
  });

  const closeGate = page.getByRole("button", { name: "Close publish gate" });
  if (await closeGate.isVisible()) await closeGate.click();
  await page.getByRole("button", { name: "Close Ask Agent drawer" }).click();
  await expect(page.getByTestId("ask-agent-drawer")).toBeHidden();
}

test("opens Ask Agent via Cmd+J, streams mocked response + tool cards + Studio staging, and checks all workspace triggers", async ({
  page,
  baseURL,
}) => {
  expect(baseURL, "Playwright baseURL must be configured").toBeTruthy();
  if (baseURL === undefined) throw new Error("Playwright baseURL must be configured");
  const stack = await startIsolatedAgentUiStack(baseURL);
  const errors = trackPageErrors(page);
  try {
    await enableFullCockpitMode(page);
    await runDrawerStreamingAndStudioStage(page, stack.webUrl);
    await verifyWorkspaceAskAgentTriggers(page, stack.webUrl);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("ask-agent-trigger").click();
    await expect(page.getByTestId("ask-agent-drawer")).toBeVisible();
    expect(errors.consoleErrors).toStrictEqual([]);
    expect(errors.pageErrors).toStrictEqual([]);
  } finally {
    await stack.cleanup();
  }
});

test("shows instructive empty state when zero AI providers are configured and navigates to /settings", async ({
  page,
}) => {
  await enableFullCockpitMode(page);
  const errors = trackPageErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.getByTestId("ask-agent-trigger").click();
  await expect(page.getByTestId("ask-agent-unconfigured-provider")).toBeVisible();
  await page.getByTestId("ask-agent-connect-provider").click();

  await expect(page).toHaveURL(/\/settings\?tab=ai-providers$/u);
  await expect(page.getByTestId("settings-ai-providers")).toBeVisible();
  expect(errors.consoleErrors).toStrictEqual([]);
  expect(errors.pageErrors).toStrictEqual([]);
});
