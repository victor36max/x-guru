import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchAgentUiCommand, resetAgentUiBridgeStore, resetStageVisibilityStore } from "../lib";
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

interface MockOnboardingState {
  readonly followers: number;
  configured: boolean;
  synced: boolean;
  handle: string;
  failSyncOnce: number | undefined;
}

const MOCK_SYNC_POSTS = [
  {
    id: "p-1",
    body: "My $12 coffee experiment beat paid ads by 4x this week.",
    views: 210,
    likes: 12,
    replies: 4,
    bookmarks: 6,
  },
  {
    id: "p-2",
    body: "Excited to announce our big v2 launch today!",
    views: 90,
    likes: 2,
    replies: 0,
    bookmarks: 0,
  },
];

function buildMockSyncResponse(state: MockOnboardingState, body: Record<string, unknown>) {
  if (state.failSyncOnce !== undefined) {
    const code = state.failSyncOnce;
    state.failSyncOnce = undefined;
    return jsonResponse({
      ok: false,
      mode: "http_error",
      error: `X API GET /users/by/username/bad failed with HTTP ${String(code)}.`,
      statusCode: code,
    });
  }
  state.handle = typeof body["handle"] === "string" ? body["handle"] : "victor_stage0";
  state.synced = true;
  return jsonResponse({
    ok: true,
    mode: "live",
    data: {
      profile: {
        id: "u-67",
        username: state.handle,
        name: "Victor Builder",
        description: "Building local-first tools in public.",
        profileImageUrl: null,
        pinnedTweetId: "tw-pin-1",
        followersCount: state.followers,
        followingCount: 137,
        tweetCount: 12,
        verified: true,
        verifiedType: "blue",
      },
      importedPosts: {
        parsedCount: 2,
        importedCount: 2,
        updatedCount: 0,
        skippedRepliesCount: 0,
        posts: MOCK_SYNC_POSTS,
      },
    },
  });
}

function buildMockProfileResponse(state: MockOnboardingState) {
  const tier =
    state.followers >= 10_000
      ? "stage_3_scale"
      : state.followers >= 1000
        ? "stage_2_winners"
        : state.followers >= 100
          ? "stage_1_signal"
          : "stage_0_foundation";
  return jsonResponse(
    makeProfileResponse(
      { handle: state.handle, followerCount: state.followers, xApiEnabled: true },
      {
        hasXApiBearerToken: state.configured,
        maskedBearerToken: state.configured ? "****1234" : null,
      },
      {
        xApiConfigured: state.configured,
        hasSyncedProfile: state.synced,
        lastXSyncAt: state.synced ? "2026-12-27T07:00:00.000Z" : null,
        stageTier: tier,
        syncStats: {
          recentPostsCount: state.synced ? 2 : 0,
          rollingMedianViews: state.synced ? 150 : 0,
          sfAudit: {
            total: state.synced ? 2 : 0,
            strangerCount: state.synced ? 1 : 0,
            friendCount: state.synced ? 1 : 0,
            strangerRatio: state.synced ? 0.5 : 0,
          },
        },
      },
    ),
  );
}

function resolveOnboardingRequest(
  state: MockOnboardingState,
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
    return buildMockSyncResponse(state, body);
  }
  if (url.includes("/api/profile")) return buildMockProfileResponse(state);
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus({ xApiEnabled: true }));
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(makeLiveSnapshot({ xApiEnabled: true }));
  }
  if (url.includes("/api/ai/providers") || url.includes("/api/ai/models")) {
    return jsonResponse({
      providers: [],
      models: [],
      defaults: { providerId: null, modelId: null, thinkingLevel: "off" },
    });
  }
  if (url.includes("/api/ai/import-pi/preview")) {
    return jsonResponse({ available: false, credentials: [], customProviders: [] });
  }
  if (url.includes("/api/posts")) return jsonResponse({ posts: [] });
  if (url.includes("/api/today/quest")) {
    return jsonResponse({ summary: makeTodayResponse().questSummary, days: [] });
  }
  return jsonResponse(makeTodayResponse());
}

function setupOnboardingFetch(
  opts: {
    readonly followers?: number;
    readonly failSyncStatus?: number;
    readonly startSynced?: boolean;
  } = {},
) {
  const state: MockOnboardingState = {
    followers: opts.followers ?? 67,
    configured: opts.startSynced === true,
    synced: opts.startSynced === true,
    handle: opts.startSynced === true ? "victor_stage0" : "",
    failSyncOnce: opts.failSyncStatus,
  };
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    return Promise.resolve(resolveOnboardingRequest(state, url, method, parseJsonBody(init?.body)));
  });
}

async function runFullStep1And2Flow() {
  setupOnboardingFetch({ followers: 67, failSyncStatus: 401 });
  renderAppAtRoute("/");
  expect(await screen.findByTestId("onboarding-gate")).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Workspaces" })).toBeNull();

  fireEvent.click(screen.getByTestId("onboarding-sync-btn"));
  expect(await screen.findByTestId("onboarding-sync-error")).toBeTruthy();

  setFieldValue(screen.getByLabelText("X API Bearer Token"), "bad-token");
  setFieldValue(screen.getByLabelText("Your X @handle"), "@victor_stage0");
  fireEvent.click(screen.getByTestId("onboarding-sync-btn"));
  expect((await screen.findByTestId("onboarding-sync-error")).textContent).toContain("401/403");

  setFieldValue(screen.getByLabelText("X API Bearer Token"), "valid-token-1234");
  fireEvent.click(screen.getByTestId("onboarding-sync-btn"));
  const snapshot = await screen.findByTestId("onboarding-synced-snapshot");
  expect(snapshot.textContent).toContain("@victor_stage0");
  expect(snapshot.textContent).toContain("67");
  expect(screen.getByTestId("onboarding-stage-diagnosis").textContent).toContain("Stage 0 · 0–99");

  fireEvent.click(screen.getByTestId("onboarding-continue-step2-btn"));
  expect(await screen.findByTestId("onboarding-step2-panel")).toBeTruthy();
  fireEvent.click(screen.getByTestId("onboarding-enter-cockpit-btn"));
}

async function assertStage0CockpitAndShowAllToggle() {
  expect(await screen.findByTestId("stage-mission-card")).toBeTruthy();
  expect(screen.getByTestId("stage-mission-badge").textContent).toContain("Stage 0 · 0–99");
  expect(screen.getByTestId("stage0-focused-today")).toBeTruthy();
  expect(screen.getByTestId("focus-card-s0-profile-topics")).toBeTruthy();
  expect(screen.getByTestId("focus-card-s0-four-line-intro")).toBeTruthy();
  expect(screen.getByTestId("focus-card-s0-stranger-rooms")).toBeTruthy();
  expect(screen.getByTestId("focus-card-s0-life-interviewer")).toBeTruthy();

  const nav = screen.getByRole("navigation", { name: "Workspaces" });
  expect(within(nav).queryByRole("link", { name: /Lab/iu })).toBeNull();
  expect(within(nav).queryByRole("link", { name: /Day-Zero Calibration/iu })).toBeNull();

  fireEvent.click(screen.getByTestId("show-all-tools-switch"));
  await waitFor(() => {
    expect(within(nav).getByRole("link", { name: /Lab/iu })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: /Day-Zero Calibration/iu })).toBeTruthy();
  });
  expect(screen.queryByTestId("stage0-focused-today")).toBeNull();
}

describe("Sync-First Onboarding Gate — Step 1 & Step 2 flow", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
  });

  it("gates unsynced boot, handles 401 inline error, syncs Stage 0, and reveals all tools on toggle", async () => {
    await runFullStep1And2Flow();
    await assertStage0CockpitAndShowAllToggle();
    expect(screen.getByTestId("stage-mission-card")).toBeTruthy();
  });

  it("allows direct /settings access when unsynced", async () => {
    setupOnboardingFetch({ followers: 0 });
    renderAppAtRoute("/settings");
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeTruthy();
    expect(screen.queryByTestId("onboarding-gate")).toBeNull();
  });
});

describe("Stage 0 progressive UI — agent auto-reveal and offline escape hatch", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
  });

  it("auto-reveals hidden workspace when xguru_ui_navigate targets /lab in Stage 0", async () => {
    setupOnboardingFetch({ followers: 67, startSynced: true });
    const { router } = renderAppAtRoute("/");
    expect(await screen.findByTestId("stage-mission-card")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    expect(within(nav).queryByRole("link", { name: /Lab/iu })).toBeNull();

    dispatchAgentUiCommand({
      commandId: "cmd-open-lab-1",
      action: "navigate",
      payload: { route: "/lab", tab: "repair" },
      sessionId: null,
      issuedAt: new Date().toISOString(),
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/lab");
      expect(within(nav).getByRole("link", { name: /Lab/iu })).toBeTruthy();
    });
  });

  it("supports offline skip hatch and reports missing handle on Sync X Now", async () => {
    setupOnboardingFetch({ followers: 67 });
    renderAppAtRoute("/");
    expect(await screen.findByTestId("onboarding-gate")).toBeTruthy();
    fireEvent.click(screen.getByTestId("onboarding-skip-offline-btn"));

    expect(await screen.findByTestId("stage-mission-card")).toBeTruthy();
    fireEvent.click(screen.getByTestId("today-sync-x-btn"));
    expect((await screen.findByTestId("today-sync-status")).textContent).toContain("handle");
  });
});
