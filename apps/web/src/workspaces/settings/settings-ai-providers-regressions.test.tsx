import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MockOAuthEventSource,
  type MockAiServerState,
  createMockAiServer,
} from "../../test/ai-providers-mock";
import { readInputValue, renderAppAtRoute, setFieldValue } from "../../test/test-helpers";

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

function markOllamaSecured(state: MockAiServerState) {
  state.providers = state.providers.map((p) =>
    p.id === "ollama" ? { ...p, hasCustomApiKey: true, customHeaderNames: ["X-Gateway-Mode"] } : p,
  );
}

function findCustomPutBody(calls: readonly (readonly unknown[])[], providerId: string): string {
  const match = calls.find(([u, init]) => {
    const isTarget = typeof u === "string" && u.includes(`/api/ai/providers/custom/${providerId}`);
    const isPut =
      typeof init === "object" && init !== null && "method" in init && init.method === "PUT";
    return isTarget && isPut;
  });
  const init = match?.[1];
  return typeof init === "object" &&
    init !== null &&
    "body" in init &&
    typeof init.body === "string"
    ? init.body
    : "";
}

async function testCustomEditPreservationAndRace() {
  const { spy, state } = createMockAiServer({ piAvailable: false });
  markOllamaSecured(state);
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("tab", { name: /Custom Providers/iu }));
  expect(
    screen.getByRole("button", { name: "Delete Local Ollama" }).dataset.agentConfirm,
  ).toBeTruthy();

  let releaseGate: (() => void) | undefined;
  state.modelsGate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit Local Ollama" }));
  fireEvent.click(screen.getByRole("button", { name: "LM Studio Preset" }));
  releaseGate?.();
  await waitFor(() => {
    expect(readInputValue(screen.getByLabelText("Provider ID"))).toBe("lm-studio");
  });

  fireEvent.click(screen.getByRole("button", { name: "Edit Local Ollama" }));
  expect(await screen.findByTestId("custom-preserved-headers-note")).toBeTruthy();
  fireEvent.click(screen.getByRole("switch", { name: "Clear saved API key" }));
  fireEvent.click(screen.getByRole("switch", { name: "Clear saved headers" }));
  fireEvent.click(screen.getByRole("button", { name: "Update Custom Provider" }));
  expect(await screen.findByText(/Custom provider "Local Ollama" saved/iu)).toBeTruthy();
  const putBody = findCustomPutBody(spy.mock.calls, "ollama");
  expect(putBody).toContain('"apiKey":null');
  expect(putBody).toContain('"headers":null');
}

async function testPiImportModalErrorAndReset() {
  createMockAiServer({ failPiImportOnce: true });
  await openAiProvidersTab();
  fireEvent.click(await screen.findByRole("button", { name: /Import providers from Pi/iu }));
  const confirmBtn = await screen.findByRole("button", { name: /Confirm Import/iu });
  expect(confirmBtn.dataset.agentConfirm).toBeTruthy();
  fireEvent.click(confirmBtn);
  expect((await screen.findByTestId("pi-import-modal-error")).textContent).toContain(
    "Pi directory permission denied",
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: /Import providers from Pi/iu }));
  expect(screen.queryByTestId("pi-import-modal-error")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Confirm Import/iu }));
  return screen.findByText(/Imported: xai, local-vllm/iu);
}

async function testOAuthLinksCollapsibleAndReplay() {
  const { state } = createMockAiServer({ piAvailable: false });
  await openAiProvidersTab();
  fireEvent.click(screen.getByRole("button", { name: "Sign in to xAI" }));
  const oauthEs = await waitForOAuthStream();
  const trigger = screen.getByRole("button", { name: /Doesn't work\?/iu });
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-controls")).toBeTruthy();
  expect(screen.getByTestId("oauth-troubleshoot-panel")).toBeTruthy();

  oauthEs.emitOAuth({
    type: "info",
    message: "Need help activating your device?",
    links: [{ url: "https://x.ai/docs", label: "xAI Activation Docs" }],
  });
  const helpLink = await screen.findByRole("link", { name: /xAI Activation Docs/iu });
  expect(helpLink.getAttribute("href")).toBe("https://x.ai/docs");
  expect(helpLink.getAttribute("target")).toBe("_blank");
  expect(helpLink.getAttribute("rel")).toBe("noopener noreferrer");

  oauthEs.emitOAuth({
    type: "prompt",
    prompt: { promptId: "p-replay", type: "manual_code", message: "Paste callback URL" },
  });
  setFieldValue(await screen.findByLabelText(/Paste callback URL/iu), "code-123");
  fireEvent.click(screen.getByRole("button", { name: /Submit Verification/iu }));
  await waitFor(() => {
    expect(state.answeredPrompts).toContainEqual({ attemptId: "att-1", value: "code-123" });
  });
  oauthEs.emitOAuth({
    type: "prompt",
    prompt: { promptId: "p-replay", type: "manual_code", message: "Paste callback URL" },
  });
  return screen.queryByLabelText(/Paste callback URL/iu);
}

describe("SettingsAiProvidersSection — Regressions (Pi Modal, OAuth Replay/Links, Custom Edit)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockOAuthEventSource.instances = [];
    vi.stubGlobal("EventSource", MockOAuthEventSource);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows Pi import error inside the open AlertDialog and clears stale errors on reopen", async () => {
    expect(await testPiImportModalErrorAndReset()).toBeTruthy();
  });

  it("renders OAuth info.links, uses Collapsible troubleshooting, and ignores replayed answered prompts", async () => {
    expect(await testOAuthLinksCollapsibleAndReplay()).toBeNull();
  });

  it("preserves custom provider credentials, supports explicit clear switches, and ignores stale edits", async () => {
    await testCustomEditPreservationAndRace();
    expect(screen.getByTestId("settings-ai-providers")).toBeTruthy();
  });
});
