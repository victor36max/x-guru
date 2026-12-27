import type { StageTier } from "@x-guru/core";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getShowAllTools, resetAgentUiBridgeStore, resetStageVisibilityStore } from "../lib";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";

interface MockSyncState {
  configured: boolean;
  synced: boolean;
  handle: string;
}

function makeStageProfile(
  followerCount: number,
  stageTier: StageTier,
  opts: { readonly configured: boolean; readonly synced: boolean; readonly handle: string },
) {
  return makeProfileResponse(
    { handle: opts.handle, followerCount, xApiEnabled: true },
    {
      hasXApiBearerToken: opts.configured,
      maskedBearerToken: opts.configured ? "****1234" : null,
    },
    {
      xApiConfigured: opts.configured,
      hasSyncedProfile: opts.synced,
      lastXSyncAt: opts.synced ? "2026-12-27T07:00:00.000Z" : null,
      stageTier,
    },
  );
}

function makeEscapeSyncResponse(state: MockSyncState, body: Record<string, unknown>): Response {
  state.handle = typeof body["handle"] === "string" ? body["handle"] : "escape_stage0";
  state.synced = true;
  return jsonResponse({
    ok: true,
    mode: "live",
    data: {
      profile: {
        id: "u-escape",
        username: state.handle,
        name: "Escape Tester",
        description: "Testing settings return path.",
        profileImageUrl: null,
        pinnedTweetId: "tw-1",
        followersCount: 67,
        followingCount: 90,
        tweetCount: 8,
        verified: true,
        verifiedType: "blue",
      },
      importedPosts: {
        parsedCount: 1,
        importedCount: 1,
        updatedCount: 0,
        skippedRepliesCount: 0,
        posts: [
          { id: "p-1", body: "Real $12 post.", views: 200, likes: 10, replies: 2, bookmarks: 4 },
        ],
      },
    },
  });
}

function resolveOnboardingSettingsEscape(
  state: MockSyncState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response {
  if (url.includes("/api/profile/credentials") && method === "PUT") {
    state.configured = true;
    return jsonResponse({
      credentials: {
        credentialsPath: "/tmp/credentials.json",
        hasXApiBearerToken: true,
        hasXApiUserToken: false,
        maskedBearerToken: "****1234",
        maskedUserToken: null,
      },
    });
  }
  if (url.includes("/api/xapi/sync/profile") && method === "POST") {
    return makeEscapeSyncResponse(state, body);
  }
  if (url.includes("/api/profile")) {
    return jsonResponse(makeStageProfile(67, "stage_0_foundation", state));
  }
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus({ xApiEnabled: true }));
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(makeLiveSnapshot({ xApiEnabled: true }));
  }
  if (url.includes("/api/ai/")) {
    return jsonResponse({
      available: false,
      credentials: [],
      customProviders: [],
      providers: [],
      models: [],
      defaults: { providerId: null, modelId: null, thinkingLevel: "off" },
    });
  }
  if (url.includes("/api/posts")) return jsonResponse({ posts: [] });
  if (url.includes("/api/today/quest")) {
    return jsonResponse({ summary: makeTodayResponse().questSummary, days: [] });
  }
  return jsonResponse(makeTodayResponse());
}

function setupOnboardingEscapeFetch() {
  const state: MockSyncState = { configured: false, synced: false, handle: "" };
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, init) =>
      Promise.resolve(
        resolveOnboardingSettingsEscape(
          state,
          extractUrl(input),
          init?.method ?? "GET",
          parseJsonBody(init?.body),
        ),
      ),
    );
}

function setupStudioStageFetch(followerCount: number, stageTier: StageTier) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = extractUrl(input);
    if (url.includes("/api/profile")) {
      return Promise.resolve(
        jsonResponse(
          makeStageProfile(followerCount, stageTier, {
            configured: true,
            synced: true,
            handle: "studio_stage_user",
          }),
        ),
      );
    }
    if (url.includes("/api/posts")) return Promise.resolve(jsonResponse({ posts: [] }));
    if (url.includes("/api/studio/starters")) {
      return Promise.resolve(jsonResponse({ starters: [], categories: [] }));
    }
    if (url.includes("/api/studio/intros")) {
      return Promise.resolve(jsonResponse({ versions: [], pinned: null }));
    }
    if (url.includes("/api/studio/visual-assets")) {
      return Promise.resolve(jsonResponse({ assets: [] }));
    }
    if (url.includes("/api/vault/stories")) return Promise.resolve(jsonResponse({ stories: [] }));
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(makeXApiStatus({ xApiEnabled: true })));
    }
    return Promise.resolve(jsonResponse(makeLiveSnapshot({ xApiEnabled: true })));
  });
}

function resetStores() {
  vi.restoreAllMocks();
  resetStageVisibilityStore();
  resetAgentUiBridgeStore();
}

describe("ENG-24 spec regressions — OnboardingGate settings escape", () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it("lands in synced cockpit after syncing in OnboardingGate, opening Settings, and returning to /", async () => {
    setupOnboardingEscapeFetch();
    const { router } = renderAppAtRoute("/");
    expect(await screen.findByTestId("onboarding-gate")).toBeTruthy();

    setFieldValue(screen.getByLabelText("X API Bearer Token"), "valid-token-escape");
    setFieldValue(screen.getByLabelText("Your X @handle"), "@escape_stage0");
    fireEvent.click(screen.getByTestId("onboarding-sync-btn"));
    expect(await screen.findByTestId("onboarding-synced-snapshot")).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "Open Settings" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
    expect(screen.queryByTestId("onboarding-gate")).toBeNull();

    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    fireEvent.click(within(nav).getByRole("link", { name: /Today/iu }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
      expect(screen.getByTestId("stage-mission-card")).toBeTruthy();
    });
    expect(screen.queryByTestId("onboarding-gate")).toBeNull();
  });
});

describe("ENG-24 spec regressions — Stage 0 Studio Composer 5-Hook Lab", () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it("hides 5-Hook Lab footer button in Stage 0 and opens hooks tab once Show all tools reveals it", async () => {
    setupStudioStageFetch(67, "stage_0_foundation");
    renderAppAtRoute("/studio");
    expect(await screen.findByLabelText("Main Post Copy")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /5-Hook Lab & 40 Starters/iu })).toBeNull();
    expect(screen.queryByRole("button", { name: /5-Hook Lab/iu })).toBeNull();

    fireEvent.click(screen.getByTestId("studio-reveal-all-tabs"));
    const hookLabBtn = await screen.findByRole("button", { name: /5-Hook Lab \(0\/5\)/iu });
    fireEvent.click(hookLabBtn);

    await waitFor(() => {
      expect(
        screen
          .getByRole("tab", { name: /5-Hook Lab & 40 Starters/iu })
          .getAttribute("aria-selected"),
      ).toBe("true");
    });
  });

  it("opens 5-Hook Lab from Composer footer in Stage 1 without toggling Show all tools", async () => {
    setupStudioStageFetch(450, "stage_1_signal");
    renderAppAtRoute("/studio");
    const hookLabBtn = await screen.findByRole("button", { name: /5-Hook Lab \(0\/5\)/iu });
    fireEvent.click(hookLabBtn);

    await waitFor(() => {
      expect(
        screen
          .getByRole("tab", { name: /5-Hook Lab & 40 Starters/iu })
          .getAttribute("aria-selected"),
      ).toBe("true");
    });
    expect(getShowAllTools()).toBe(false);
  });
});
