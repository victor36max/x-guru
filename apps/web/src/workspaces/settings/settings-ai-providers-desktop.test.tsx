import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockOAuthEventSource, createMockAiServer } from "../../test/ai-providers-mock";
import { renderAppAtRoute } from "../../test/test-helpers";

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

describe("SettingsAiProvidersSection — X-Guru.app desktop OAuth bridge", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockOAuthEventSource.instances = [];
    vi.stubGlobal("EventSource", MockOAuthEventSource);
  });

  afterEach(() => {
    Object.defineProperty(window, "xguruDesktop", { configurable: true, value: undefined });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("auto-opens auth_url and routes direct links via xguruDesktop.openExternalAuthUrl without window.open", async () => {
    createMockAiServer({ piAvailable: false });
    const desktopOpen = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve());
    const windowOpenSpy = vi.spyOn(window, "open");
    Object.defineProperty(window, "xguruDesktop", {
      configurable: true,
      value: { isDesktop: true, openExternalAuthUrl: desktopOpen },
    });

    renderAppAtRoute("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: /AI Providers & Subscriptions/iu }));
    await screen.findByTestId("settings-ai-providers");
    fireEvent.click(screen.getByRole("button", { name: "Reconnect Anthropic" }));
    const oauthEs = await waitForOAuthStream();
    oauthEs.emitOAuth({
      type: "auth_url",
      url: "https://claude.ai/oauth/authorize?state=desktop",
      instructions: "Authorize Claude in your default browser.",
    });

    await waitFor(() => {
      expect(desktopOpen).toHaveBeenCalledWith("https://claude.ai/oauth/authorize?state=desktop");
    });
    fireEvent.click(screen.getByRole("link", { name: /Direct sign-in link/iu }));
    expect(desktopOpen).toHaveBeenCalledTimes(2);
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });
});
