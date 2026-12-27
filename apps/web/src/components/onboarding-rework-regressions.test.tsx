import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AudienceCrmContactDto,
  resetAgentUiBridgeStore,
  resetStageVisibilityStore,
} from "../lib";
import { MockBridgeEventSource } from "../lib/agent-ui-bridge-test-fixtures";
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

function createDeferredResponse() {
  let resolveFn: ((value: Response) => void) | null = null;
  const promise = new Promise<Response>((resolve) => {
    resolveFn = resolve;
  });
  return {
    promise,
    resolve: (value: Response) => {
      resolveFn?.(value);
    },
  };
}

function makeStage0Profile(configured: boolean, synced: boolean, handle: string) {
  return makeProfileResponse(
    { handle, followerCount: 67, xApiEnabled: true },
    { hasXApiBearerToken: configured, maskedBearerToken: configured ? "****1234" : null },
    {
      xApiConfigured: configured,
      hasSyncedProfile: synced,
      lastXSyncAt: synced ? "2026-12-27T07:00:00.000Z" : null,
      stageTier: "stage_0_foundation",
    },
  );
}

function makeLiveSyncPayload(handle: string) {
  return jsonResponse({
    ok: true,
    mode: "live",
    data: {
      profile: {
        id: "u-race",
        username: handle,
        name: "Race Tester",
        description: "SSE race test.",
        profileImageUrl: null,
        pinnedTweetId: "tw-1",
        followersCount: 67,
        followingCount: 95,
        tweetCount: 5,
        verified: true,
        verifiedType: "blue",
      },
      importedPosts: {
        parsedCount: 1,
        importedCount: 1,
        updatedCount: 0,
        skippedRepliesCount: 0,
        posts: [{ id: "p1", body: "My $12 test.", views: 180, likes: 8, replies: 2, bookmarks: 3 }],
      },
    },
  });
}

function resolveSseRaceResponse(
  url: string,
  method: string,
  syncPromise: Promise<Response>,
  state: { synced: boolean },
): Promise<Response> {
  if (url.includes("/api/profile/credentials") && method === "PUT") {
    return Promise.resolve(
      jsonResponse({
        credentials: {
          credentialsPath: "/tmp/credentials.json",
          hasXApiBearerToken: true,
          hasXApiUserToken: false,
          maskedBearerToken: "****1234",
          maskedUserToken: null,
        },
      }),
    );
  }
  if (url.includes("/api/xapi/sync/profile") && method === "POST") return syncPromise;
  if (url.includes("/api/profile")) {
    return Promise.resolve(jsonResponse(makeStage0Profile(state.synced, state.synced, "race_0")));
  }
  if (url.includes("/api/xapi/status")) {
    return Promise.resolve(jsonResponse(makeXApiStatus({ xApiEnabled: true })));
  }
  if (url.includes("/api/events/snapshot")) {
    return Promise.resolve(jsonResponse(makeLiveSnapshot({ xApiEnabled: true })));
  }
  if (url.includes("/api/ai/")) {
    return Promise.resolve(
      jsonResponse({
        available: false,
        credentials: [],
        customProviders: [],
        providers: [],
        models: [],
        defaults: { providerId: null, modelId: null, thinkingLevel: "off" },
      }),
    );
  }
  if (url.includes("/api/posts")) return Promise.resolve(jsonResponse({ posts: [] }));
  if (url.includes("/api/today/quest")) {
    return Promise.resolve(jsonResponse({ summary: makeTodayResponse().questSummary, days: [] }));
  }
  return Promise.resolve(jsonResponse(makeTodayResponse()));
}

function setupBootProfileFetch(getProfileResponse: () => Promise<Response>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = extractUrl(input);
    if (url.includes("/api/profile")) return getProfileResponse();
    if (url.includes("/api/xapi/status")) return Promise.resolve(jsonResponse(makeXApiStatus()));
    if (url.includes("/api/events/snapshot")) {
      return Promise.resolve(jsonResponse(makeLiveSnapshot()));
    }
    return Promise.resolve(jsonResponse(makeTodayResponse()));
  });
}

function makeRadarTargetContact(id: number, body: Record<string, unknown>): AudienceCrmContactDto {
  const handle = typeof body["handle"] === "string" ? body["handle"] : "mentor_1";
  const nowIso = new Date().toISOString();
  return {
    id: `crm-${String(id)}`,
    handle,
    displayName: handle,
    isMutual: body["isMutual"] === true,
    isDailyReplyTarget: body["isDailyReplyTarget"] === true,
    topicPillarId: null,
    interactionsCount: 0,
    buildingWhatNotes:
      typeof body["buildingWhatNotes"] === "string" ? body["buildingWhatNotes"] : "",
    lastInteractionAt: nowIso,
    lastZeroPitchDmAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function setupStage0RadarFetch() {
  const targets: AudienceCrmContactDto[] = [];
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/radar/crm") && method === "PUT") {
      const created = makeRadarTargetContact(targets.length + 1, parseJsonBody(init?.body));
      targets.unshift(created);
      return Promise.resolve(jsonResponse({ contact: created }));
    }
    if (url.includes("/api/radar/crm")) {
      return Promise.resolve(
        jsonResponse({
          regulars: [],
          dailyTargets: targets.filter((t) => t.isDailyReplyTarget),
          allContacts: targets,
        }),
      );
    }
    if (url.includes("/api/radar/replies")) {
      return Promise.resolve(jsonResponse({ replies: [], count: 0, capStatus: "ok" }));
    }
    if (url.includes("/api/radar/triage")) return Promise.resolve(jsonResponse({ items: [] }));
    if (url.includes("/api/posts")) return Promise.resolve(jsonResponse({ posts: [] }));
    if (url.includes("/api/profile")) {
      return Promise.resolve(jsonResponse(makeStage0Profile(true, true, "stage0_radar")));
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(makeXApiStatus({ xApiEnabled: true })));
    }
    return Promise.resolve(jsonResponse(makeLiveSnapshot({ xApiEnabled: true })));
  });
}

async function runSseRaceFlow() {
  const syncDeferred = createDeferredResponse();
  const state = { synced: false };
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
    resolveSseRaceResponse(extractUrl(input), init?.method ?? "GET", syncDeferred.promise, state),
  );
  renderAppAtRoute("/");
  expect(await screen.findByTestId("onboarding-gate")).toBeTruthy();

  setFieldValue(screen.getByLabelText("X API Bearer Token"), "valid-token-race");
  setFieldValue(screen.getByLabelText("Your X @handle"), "@race_0");
  fireEvent.click(screen.getByTestId("onboarding-sync-btn"));
  await waitFor(() => {
    expect(screen.getByTestId("onboarding-sync-btn").textContent).toContain("Syncing");
  });

  state.synced = true;
  act(() => {
    MockBridgeEventSource.instances[0]?.emit(
      "db.changed",
      new MessageEvent("db.changed", { data: JSON.stringify({ tables: ["account_profile"] }) }),
    );
  });
  await waitFor(() => {
    expect(screen.getByTestId("onboarding-gate")).toBeTruthy();
  });
  expect(screen.queryByRole("navigation", { name: "Workspaces" })).toBeNull();

  syncDeferred.resolve(makeLiveSyncPayload("race_0"));
  expect(await screen.findByTestId("onboarding-synced-snapshot")).toBeTruthy();
  fireEvent.click(screen.getByTestId("onboarding-continue-step2-btn"));
  expect(await screen.findByTestId("onboarding-step2-panel")).toBeTruthy();
  fireEvent.click(screen.getByTestId("onboarding-enter-cockpit-btn"));
}

function resetTestStores() {
  vi.restoreAllMocks();
  resetStageVisibilityStore();
  resetAgentUiBridgeStore();
}

describe("ENG-24 rework regressions — SSE race and boot skeleton", () => {
  const originalEventSource = globalThis.EventSource;
  beforeEach(() => {
    resetTestStores();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", MockBridgeEventSource);
  });
  afterEach(() => {
    resetTestStores();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", originalEventSource);
  });

  it("keeps OnboardingGate mounted when SSE db.changed updates profile mid-sync", async () => {
    await runSseRaceFlow();
    expect(await screen.findByTestId("stage-mission-card")).toBeTruthy();
  });

  it("renders boot skeleton while profile loads and falls back cleanly on error", async () => {
    const profileDeferred = createDeferredResponse();
    const fetchSpy = setupBootProfileFetch(() => profileDeferred.promise);
    renderAppAtRoute("/");
    expect(await screen.findByTestId("app-boot-skeleton")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Workspaces" })).toBeNull();
    expect(fetchSpy.mock.calls.some(([arg]) => extractUrl(arg).includes("/api/today"))).toBe(false);

    profileDeferred.resolve(jsonResponse(makeStage0Profile(false, false, "")));
    expect(await screen.findByTestId("onboarding-gate")).toBeTruthy();
  });

  it("falls back to AppShellLayout when initial profile fetch fails", async () => {
    setupBootProfileFetch(() => Promise.resolve(jsonResponse({ error: "db down" }, 500)));
    renderAppAtRoute("/");
    expect(await screen.findByRole("navigation", { name: "Workspaces" })).toBeTruthy();
    expect(screen.queryByTestId("app-boot-skeleton")).toBeNull();
  });
});

describe("ENG-24 rework regressions — Stage 0 Radar Daily 5 Targets", () => {
  beforeEach(resetTestStores);
  afterEach(resetTestStores);

  it("exposes DailyTargetsCard with quick-add and Stranger-Room loading in Stage 0", async () => {
    setupStage0RadarFetch();
    renderAppAtRoute("/radar");

    const targetsCard = await screen.findByTestId("daily-5-targets-card");
    expect(screen.getByRole("tab", { name: /Stranger Rooms & Daily 5 Replies/iu })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /Moving-Train/iu })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Why\?/iu })).toBeNull();
    expect(within(targetsCard).getByTestId("daily-targets-progress").textContent).toContain(
      "0 / 5",
    );

    const quickAdd = within(targetsCard).getByTestId("daily-target-quick-add-form");
    fireEvent.click(within(quickAdd).getByRole("button", { name: "Add Daily Target" }));
    expect(await within(quickAdd).findByText(/Enter a @handle to add/iu)).toBeTruthy();

    setFieldValue(within(quickAdd).getByLabelText("Target @Handle"), "@mentor_scale");
    setFieldValue(within(quickAdd).getByLabelText("Topic / Note (optional)"), "Local-first apps");
    fireEvent.click(within(quickAdd).getByRole("button", { name: "Add Daily Target" }));
    expect(await within(targetsCard).findByText("@mentor_scale")).toBeTruthy();

    fireEvent.click(within(targetsCard).getByRole("button", { name: "Reply" }));
    const flow = screen.getByTestId("stranger-room-flow");
    expect(within(flow).getByLabelText<HTMLInputElement>("Stranger @Handle").value).toBe(
      "mentor_scale",
    );
  });
});
