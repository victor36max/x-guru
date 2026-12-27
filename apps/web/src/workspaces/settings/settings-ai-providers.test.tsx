import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openExternalAuthUrl } from "../../lib";
import { MockOAuthEventSource, createMockAiServer } from "../../test/ai-providers-mock";
import { readInputValue, renderAppAtRoute, setFieldValue } from "../../test/test-helpers";

const agent = createAgent();

async function openAiProvidersTab() {
  renderAppAtRoute("/settings");
  fireEvent.click(await screen.findByRole("tab", { name: /AI Providers & Subscriptions/iu }));
  return screen.findByTestId("settings-ai-providers");
}

async function waitForOAuthStream(): Promise<MockOAuthEventSource> {
  let found: MockOAuthEventSource | undefined;
  await waitFor(() => {
    found = MockOAuthEventSource.instances.find((i) => i.url.includes("/api/ai/auth/stream/"));
    expect(found).toBeDefined();
  });
  if (found === undefined) {
    throw new Error("Expected OAuth EventSource instance");
  }
  return found;
}

async function testDeviceCodeOAuthFlow() {
  createMockAiServer({ piAvailable: false });
  const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn<() => Promise<void>>().mockResolvedValue() },
  });
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("button", { name: "Sign in to xAI" }));
  const oauthEs = await waitForOAuthStream();
  oauthEs.emitOAuth({
    type: "device_code",
    userCode: "XGURU-7777",
    verificationUri: "https://x.ai/activate",
    verificationUriComplete: "https://x.ai/activate?code=XGURU-7777",
    expiresInSeconds: 120,
  });
  expect((await screen.findByTestId("oauth-device-code")).textContent).toContain("XGURU-7777");
  expect(screen.getByTestId("oauth-countdown").textContent).toContain("02:00");
  fireEvent.click(screen.getByRole("button", { name: /Copy Code/iu }));
  expect(await screen.findByRole("button", { name: /Copied Code/iu })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Open Verification Page/iu }));
  expect(openSpy).toHaveBeenCalledWith(
    "https://x.ai/activate?code=XGURU-7777",
    "_blank",
    "noopener,noreferrer",
  );
  expect(await screen.findByText(/Browser popup was blocked/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Doesn't work\?/iu }));
  expect(screen.getByTestId("oauth-troubleshoot-panel")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Copy Sign-In Link/iu }));
  expect(await screen.findByRole("button", { name: /Link Copied/iu })).toBeTruthy();
  oauthEs.emitOAuth({ type: "progress", message: "Verifying token…" });
  expect(await screen.findByText("Verifying token…")).toBeTruthy();
  oauthEs.emitOAuth({ type: "done", providerId: "xai", authKind: "oauth" });
  expect((await screen.findByTestId("oauth-connected-banner")).textContent).toContain(
    "xAI connected",
  );
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
}

async function testSelectAndManualCodeOAuthFlow() {
  const { state } = createMockAiServer({ piAvailable: false });
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("button", { name: "Reconnect Anthropic" }));
  const oauthEs = await waitForOAuthStream();
  oauthEs.emitOAuth({
    type: "auth_url",
    url: "https://claude.ai/oauth/authorize",
    instructions: "Authorize Claude Pro/Max in your browser.",
  });
  expect(await screen.findByRole("button", { name: /Open Sign-In Page/iu })).toBeTruthy();
  oauthEs.emitOAuth({
    type: "prompt",
    prompt: {
      promptId: "p-select",
      type: "select",
      message: "Choose sign-in method",
      default: "manual",
      options: [
        { id: "browser", label: "Browser Redirect", description: "Automatic localhost callback" },
        { id: "manual", label: "Paste Code", description: "Copy authorization code manually" },
      ],
    },
  });
  fireEvent.click(await screen.findByRole("button", { name: /Paste Code/iu }));
  await waitFor(() => {
    expect(state.answeredPrompts).toContainEqual({ attemptId: "att-1", value: "manual" });
  });
  oauthEs.emitOAuth({
    type: "prompt",
    prompt: { promptId: "p-code", type: "manual_code", message: "Paste callback URL or code" },
  });
  setFieldValue(await screen.findByLabelText(/Paste callback URL or code/iu), "auth-code-999");
  fireEvent.click(screen.getByRole("button", { name: /Submit Verification/iu }));
  await waitFor(() => {
    expect(state.answeredPrompts).toContainEqual({ attemptId: "att-1", value: "auth-code-999" });
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => {
    expect(state.cancelledAttempts).toContain("att-1");
  });
}

async function testCustomProvidersCrudFlow() {
  const { spy } = createMockAiServer({ piAvailable: false });
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("tab", { name: /Custom Providers/iu }));
  expect(screen.getByTestId("custom-provider-row-ollama")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Edit Local Ollama" }));
  expect(await screen.findByText(/Edit Custom Provider \(ollama\)/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "New Provider" }));
  fireEvent.click(screen.getByRole("button", { name: "LM Studio Preset" }));
  expect(readInputValue(screen.getByLabelText("Provider ID"))).toBe("lm-studio");
  fireEvent.click(screen.getByRole("button", { name: "Ollama Preset" }));
  setFieldValue(screen.getByLabelText("Provider ID"), "my-proxy");
  setFieldValue(screen.getByLabelText("Display Name"), "My Local Proxy");
  setFieldValue(screen.getByLabelText("Base URL"), "http://127.0.0.1:11434/v1");
  fireEvent.click(screen.getByRole("button", { name: "Add Header" }));
  setFieldValue(screen.getByLabelText("Header Name #1"), "X-Gateway-Mode");
  setFieldValue(screen.getByLabelText("Header Value #1"), "local");
  fireEvent.click(screen.getByRole("button", { name: "Add Model" }));
  setFieldValue(screen.getByLabelText("Model ID #2"), "deepseek-r1:14b");
  fireEvent.click(screen.getByRole("switch", { name: "Reasoning #2" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Custom Provider" }));
  expect(await screen.findByText(/Custom provider "My Local Proxy" saved/iu)).toBeTruthy();
  expect(spy).toHaveBeenCalledWith(
    "/api/ai/providers/custom/my-proxy",
    expect.objectContaining({ method: "PUT" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Delete My Local Proxy" }));
  expect(await screen.findByText(/Deleted custom provider "my-proxy"/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Save Custom Provider" }));
  expect(await screen.findByText(/Provider ID must be/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Add Header" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove header 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Model" }));
  setFieldValue(screen.getByLabelText("Display Name #2"), "Reasoner");
  setFieldValue(screen.getByLabelText("Context Window #2"), "64000");
  setFieldValue(screen.getByLabelText("Max Tokens #2"), "4096");
  fireEvent.click(screen.getByRole("button", { name: "Remove model 2" }));
  setFieldValue(screen.getByLabelText("API Key (Optional)"), "optional-key");
}

describe("SettingsAiProvidersSection — Subscriptions & Pi Import", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockOAuthEventSource.instances = [];
    vi.stubGlobal("EventSource", MockOAuthEventSource);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("recovers from load error, disconnects subscription, and confirms Pi import", async () => {
    const { spy } = createMockAiServer({ failProvidersOnce: true });
    renderAppAtRoute("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: /AI Providers & Subscriptions/iu }));
    expect(await screen.findByText(/Could not load AI Providers/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("settings-ai-providers")).toBeTruthy();
    expect((await screen.findByTestId("pi-import-banner")).textContent).toContain("xai (OAuth)");
    fireEvent.click(screen.getByRole("button", { name: /Import providers from Pi/iu }));
    expect(await screen.findByText(/Import providers from Pi \(~\/\.pi\/agent\)\?/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Confirm Import/iu }));
    expect(await screen.findByText(/Imported: xai, local-vllm/iu)).toBeTruthy();
    const disconnectBtn = screen.getByRole("button", { name: "Disconnect Anthropic" });
    expect(disconnectBtn.dataset.agentConfirm).toBeTruthy();
    fireEvent.click(disconnectBtn);
    expect(await screen.findByText(/Disconnected anthropic/iu)).toBeTruthy();
    expect(spy).toHaveBeenCalledWith(
      "/api/ai/providers/anthropic/credential",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("drives OAuth device-code sign-in, troubleshooting, and completion", async () => {
    await testDeviceCodeOAuthFlow();
    expect(screen.queryByTestId("oauth-device-code")).toBeNull();
  });

  it("handles OAuth select + manual_code prompts and cancels on close", async () => {
    await testSelectAndManualCodeOAuthFlow();
    expect(screen.queryByRole("button", { name: /Open Sign-In Page/iu })).toBeNull();
  });
});

async function testSecretPromptAndDesktopBridge() {
  const { state } = createMockAiServer({ piAvailable: false });
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("button", { name: "Sign in to xAI" }));
  const firstEs = await waitForOAuthStream();
  firstEs.emitOAuth({
    type: "prompt",
    prompt: { promptId: "sec-1", type: "secret", message: "Enter one-time secret" },
  });
  fireEvent.click(await screen.findByRole("button", { name: /Submit Verification/iu }));
  expect(await screen.findByText(/Enter a value before submitting/iu)).toBeTruthy();
  setFieldValue(screen.getByLabelText(/Enter one-time secret/iu), "secret-val");
  fireEvent.click(screen.getByRole("button", { name: /Submit Verification/iu }));
  await waitFor(() => {
    expect(state.answeredPrompts).toContainEqual({ attemptId: "att-1", value: "secret-val" });
  });
  firstEs.emitTransportError();
  expect(await screen.findByTestId("oauth-error-banner")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Try Again/iu }));
  await waitFor(() => {
    expect(state.attemptCounter).toBeGreaterThanOrEqual(2);
  });
  const desktopOpen = vi.fn<(url: string) => void>();
  Object.defineProperty(window, "xguruDesktop", {
    configurable: true,
    value: { isDesktop: true, openExternalAuthUrl: desktopOpen },
  });
  expect(openExternalAuthUrl("https://x.ai/activate")).toBe(true);
  expect(desktopOpen).toHaveBeenCalledWith("https://x.ai/activate");
  Object.defineProperty(window, "xguruDesktop", { configurable: true, value: undefined });
}

describe("SettingsAiProvidersSection — API Keys, Custom Providers & Errors", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockOAuthEventSource.instances = [];
    vi.stubGlobal("EventSource", MockOAuthEventSource);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("adds and removes built-in API keys using the searchable combobox", async () => {
    const { spy } = createMockAiServer({ piAvailable: false });
    await openAiProvidersTab();
    fireEvent.click(screen.getByRole("tab", { name: "API Keys" }));
    fireEvent.click(screen.getByRole("button", { name: "Save API Key" }));
    expect(await screen.findByText(/Enter an API key before saving/iu)).toBeTruthy();
    const pickStep = await agent.act({
      steps: [{ ref: "Built-In Provider", action: "setValue", args: ["Groq"] }],
    });
    expect(pickStep.ok).toBe(true);
    setFieldValue(screen.getByLabelText(/Groq API Key/iu), "gsk_test_secret_123");
    fireEvent.click(screen.getByRole("button", { name: "Save API Key" }));
    expect(await screen.findByText(/API key saved locally for Groq/iu)).toBeTruthy();
    expect(spy).toHaveBeenCalledWith(
      "/api/ai/providers/groq/api-key",
      expect.objectContaining({ method: "POST" }),
    );
    const removeKeyBtn = await screen.findByRole("button", { name: "Remove Groq Key" });
    expect(removeKeyBtn.dataset.agentConfirm).toBeTruthy();
    fireEvent.click(removeKeyBtn);
    expect(await screen.findByText(/Removed stored API key for groq/iu)).toBeTruthy();
  });

  it("performs Custom Providers CRUD with Ollama/LM Studio presets, headers, and models", async () => {
    await testCustomProvidersCrudFlow();
    expect(readInputValue(screen.getByLabelText("API Key (Optional)"))).toBe("optional-key");
  });

  it("handles OAuth secret prompt, stream transport error, restart, and desktop bridge", async () => {
    await testSecretPromptAndDesktopBridge();
    expect(screen.getByTestId("settings-ai-providers")).toBeTruthy();
  });
});
