import { type Page, expect, test } from "@playwright/test";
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

function makeMockAttempt(
  status: string,
  notices: readonly unknown[] = [],
  pendingPrompt: unknown = null,
) {
  return {
    attemptId: "e2e-oauth-1",
    providerId: "xai",
    authType: "oauth",
    status,
    pendingPrompt,
    notices,
    error: status === "cancelled" ? "Cancelled" : null,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 180_000).toISOString(),
  };
}

function readAnswerValue(raw: unknown): string | null {
  if (typeof raw === "object" && raw !== null && "value" in raw && typeof raw.value === "string") {
    return raw.value;
  }
  return null;
}

const MOCK_MANUAL_PROMPT = {
  promptId: "manual-1",
  type: "manual_code",
  message: "Paste callback code if redirect did not return",
} as const;

const MOCK_OAUTH_NOTICES = [
  {
    type: "device_code",
    userCode: "XGURU-2026",
    verificationUri: "https://x.ai/activate",
    verificationUriComplete: "https://x.ai/activate?code=XGURU-2026",
    expiresInSeconds: 180,
  },
  {
    type: "info",
    message: "Need help activating your device?",
    links: [{ url: "https://x.ai/docs", label: "xAI Activation Docs" }],
  },
  {
    type: "prompt",
    prompt: MOCK_MANUAL_PROMPT,
  },
] as const;

async function installMockOAuthRoutes(page: Page, onAnswer: (value: string | null) => void) {
  let finishStream: (() => void) | undefined;
  const streamGate = new Promise<void>((resolve) => {
    finishStream = resolve;
  });
  await page.route("**/api/ai/auth/start", (route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        attempt: makeMockAttempt("waiting_prompt", MOCK_OAUTH_NOTICES, MOCK_MANUAL_PROMPT),
      }),
    }),
  );
  await page.route("**/api/ai/auth/stream/e2e-oauth-1", async (route) => {
    await streamGate;
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
      body: `event: done\ndata: ${JSON.stringify({ type: "done", providerId: "xai", authKind: "oauth" })}\n\n`,
    });
  });
  await page.route("**/api/ai/auth/answer/e2e-oauth-1", (route) => {
    const raw: unknown = route.request().postDataJSON();
    onAnswer(readAnswerValue(raw));
    finishStream?.();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ attempt: makeMockAttempt("done") }),
    });
  });
  await page.route("**/api/ai/auth/cancel/e2e-oauth-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ attempt: makeMockAttempt("cancelled") }),
    }),
  );
}

async function runMockedOAuthDialogFlow(page: Page) {
  let answeredCode: string | null = null;
  await installMockOAuthRoutes(page, (val) => {
    answeredCode = val;
  });
  await page.getByRole("button", { name: "Sign in to xAI" }).click();
  await expect(page.getByTestId("oauth-device-code")).toHaveText("XGURU-2026");
  await expect(page.getByRole("link", { name: "xAI Activation Docs" })).toHaveAttribute(
    "href",
    "https://x.ai/docs",
  );
  await page.getByRole("button", { name: "Doesn't work?" }).click();
  await expect(page.getByTestId("oauth-troubleshoot-panel")).toBeVisible();
  await page.getByLabel(/Paste callback code/u).fill("e2e-manual-code-42");
  await page.getByRole("button", { name: "Submit Verification" }).click();
  await expect.poll(() => answeredCode).toBe("e2e-manual-code-42");
  await expect(page.getByTestId("oauth-connected-banner")).toContainText("xAI connected");
  await page.getByRole("button", { name: "Done" }).click();
}

async function runApiKeyAndCustomOllamaCrud(page: Page) {
  await page.getByRole("tab", { name: "API Keys" }).click();
  await page.getByRole("combobox", { name: "Built-In Provider" }).fill("Anthropic");
  await page
    .getByRole("option", { name: /Anthropic/u })
    .first()
    .click();
  await page.getByLabel(/Anthropic API Key/u).fill("sk-ant-e2e-local-secret");
  await page.getByRole("button", { name: "Save API Key" }).click();
  await expect(page.getByText(/API key saved locally for Anthropic/u)).toBeVisible();
  await expect(page.getByTestId("apikey-row-anthropic")).toBeVisible();
  await page.getByRole("button", { name: "Remove Anthropic Key" }).click();
  await expect(page.getByText(/Removed stored API key for anthropic/u)).toBeVisible();

  await page.getByRole("tab", { name: /Custom Providers/u }).click();
  await page.getByRole("button", { name: "Ollama Preset" }).click();
  await page.getByLabel("Model ID #1").fill("deepseek-r1:8b");
  await page.getByLabel("Display Name #1").fill("DeepSeek R1 8B");
  await page.getByRole("switch", { name: "Reasoning #1" }).click();
  await page.getByRole("button", { name: "Save Custom Provider" }).click();
  await expect(page.getByText(/Custom provider "Local Ollama" saved/u)).toBeVisible();
  await expect(page.getByTestId("custom-provider-row-ollama")).toBeVisible();
}

async function verifyModelPickerAndReload(page: Page) {
  await expect(page.getByTestId("model-picker")).toBeVisible();
  await page.getByRole("combobox", { name: "Default Model" }).fill("DeepSeek R1 8B");
  await page.getByRole("option", { name: /DeepSeek R1 8B/u }).click();
  await expect(page.getByTestId("thinking-level-trigger")).toBeVisible();
  await page.getByTestId("thinking-level-trigger").click();
  await page.getByRole("option", { name: "High", exact: true }).click();
  await expect(page.getByText(/Default model settings saved/u)).toBeVisible();

  await page.reload();
  await page.getByRole("tab", { name: /AI Providers & Subscriptions/u }).click();
  await expect(page.getByRole("combobox", { name: "Default Model" })).toHaveValue("DeepSeek R1 8B");
  await expect(page.getByTestId("thinking-level-trigger")).toContainText("High");

  await page.getByRole("tab", { name: /Custom Providers/u }).click();
  await page.getByRole("button", { name: "Delete Local Ollama" }).click();
  await expect(page.getByText(/Deleted custom provider "ollama"/u)).toBeVisible();
}

test.describe("Settings AI Providers, OAuth, Custom Endpoints & Model Picker E2E", () => {
  test("supports mocked OAuth device-code/manual flow, API keys, custom Ollama CRUD, and Model Picker", async ({
    page,
    baseURL,
  }) => {
    expect(baseURL, "Playwright baseURL must be configured").toBeTruthy();
    if (baseURL === undefined) {
      throw new Error("Playwright baseURL must be configured");
    }
    const stack = await startIsolatedXApiStack(baseURL);
    try {
      const errors = trackPageErrors(page);
      await page.goto(`${stack.webUrl}/settings`);
      await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
      await page.getByRole("tab", { name: /AI Providers & Subscriptions/u }).click();
      await expect(page.getByTestId("settings-ai-providers")).toBeVisible();
      await expect(page.getByTestId("model-picker-empty")).toBeVisible();

      await runMockedOAuthDialogFlow(page);
      await runApiKeyAndCustomOllamaCrud(page);
      await verifyModelPickerAndReload(page);

      expect(errors.consoleErrors).toStrictEqual([]);
      expect(errors.pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
