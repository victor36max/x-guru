import type { Page } from "@playwright/test";

const FULL_COCKPIT_INIT_SCRIPT = [
  'window.localStorage.setItem("xguru.ui.onboardingBypassed", "true");',
  'window.localStorage.setItem("xguru.ui.showAllTools", "true");',
].join("\n");

export async function enableFullCockpitMode(page: Page): Promise<void> {
  await page.addInitScript(FULL_COCKPIT_INIT_SCRIPT);
}
