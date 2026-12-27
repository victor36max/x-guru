import type { StageTier } from "@x-guru/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dispatchAgentUiCommand,
  getShowAllTools,
  resetAgentUiBridgeStore,
  resetStageVisibilityStore,
} from "../lib";
import { MockBridgeEventSource, makeUiEnvelope } from "../lib/agent-ui-bridge-test-fixtures";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  renderAppAtRoute,
} from "../test/test-helpers";

function makeBreakoutPosts() {
  const now = Date.now();
  const makePost = (id: string, views: number, ageHours: number) => ({
    id,
    kind: "post",
    status: "published",
    body: `Post ${id} real benchmark`,
    topicPillarId: null,
    starterId: null,
    postShape: "story_short",
    storyId: null,
    xPostId: `x-${id}`,
    parentPostId: null,
    isV2Followup: false,
    deliberateOmission: null,
    quotedXPostId: null,
    views,
    likes: 20,
    replies: 5,
    bookmarks: 8,
    followsAttributed: 3,
    profileVisits: 12,
    linkClicks: 0,
    publishedAt: new Date(now - ageHours * 3_600_000).toISOString(),
    auditionEndsAt: null,
    scheduledFor: null,
    expiresAt: null,
    numericQaVerified: true,
    createdAt: new Date(now - ageHours * 3_600_000).toISOString(),
    updatedAt: new Date(now - ageHours * 3_600_000).toISOString(),
  });
  return [
    makePost("base-1", 100, 48),
    makePost("base-2", 120, 72),
    makePost("base-3", 110, 96),
    makePost("breakout-1", 900, 3),
  ];
}

const EMPTY_LAB_RESPONSE = {
  totalPublished: 0,
  batches: [],
  hitCurve: [],
  dualEngine: { reachCount: 0, conversionCount: 0, reachFollows: 0, conversionFollows: 0 },
  active: null,
  history: [],
  latest: null,
  posts: [],
  rows: [],
  topics: [],
  shapes: [],
  matrix: [],
  winner: null,
  conversions: [],
};

function resolveStageBridgeResponse(
  url: string,
  opts: {
    readonly followerCount: number;
    readonly stageTier: StageTier;
    readonly withBreakout?: boolean;
  },
): Response {
  if (url.includes("/api/profile")) {
    return jsonResponse(
      makeProfileResponse(
        { handle: "stage_tester", followerCount: opts.followerCount, xApiEnabled: true },
        { hasXApiBearerToken: true, maskedBearerToken: "****1234" },
        { xApiConfigured: true, hasSyncedProfile: true, stageTier: opts.stageTier },
      ),
    );
  }
  if (url.includes("/api/posts")) {
    return jsonResponse({ posts: opts.withBreakout === true ? makeBreakoutPosts() : [] });
  }
  if (url.includes("/api/studio/starters")) return jsonResponse({ starters: [], categories: [] });
  if (url.includes("/api/studio/intros")) return jsonResponse({ versions: [], pinned: null });
  if (url.includes("/api/studio/visual-assets")) return jsonResponse({ assets: [] });
  if (url.includes("/api/vault/stories")) return jsonResponse({ stories: [] });
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus({ xApiEnabled: true }));
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(makeLiveSnapshot({ xApiEnabled: true }));
  }
  if (url.includes("/api/lab/")) return jsonResponse(EMPTY_LAB_RESPONSE);
  if (url.includes("/api/today/quest")) {
    return jsonResponse({ summary: makeTodayResponse().questSummary, days: [] });
  }
  return jsonResponse(makeTodayResponse());
}

function mockStageBridgeFetch(opts: {
  readonly followerCount: number;
  readonly stageTier: StageTier;
  readonly withBreakout?: boolean;
}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    return Promise.resolve(resolveStageBridgeResponse(extractUrl(input), opts));
  });
}

async function runStage1HooksAndCalibrationChecks() {
  mockStageBridgeFetch({ followerCount: 450, stageTier: "stage_1_signal" });
  renderAppAtRoute("/studio");
  expect(await screen.findByRole("heading", { level: 1, name: "Studio" })).toBeTruthy();

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("s1-hooks", "stage_studio", {
        target: "hooks",
        lines: ["Hook 1", "Hook 2", "Hook 3", "Hook 4", "Hook 5"],
      }),
    );
  });
  expect(await screen.findByDisplayValue("Hook 3")).toBeTruthy();
  expect(getShowAllTools()).toBe(false);

  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("s1-cal", "set_context", { mode: "calibration_step", value: 2 }),
    );
  });
  expect(await screen.findByRole("heading", { level: 1, name: /Calibration/iu })).toBeTruthy();
  const nav = screen.getByRole("navigation", { name: "Workspaces" });
  expect(within(nav).queryByRole("link", { name: /Lab/iu })).toBeNull();
}

async function runStage0V2AutoRevealChecks() {
  mockStageBridgeFetch({ followerCount: 67, stageTier: "stage_0_foundation", withBreakout: true });
  renderAppAtRoute("/studio");
  expect(await screen.findByRole("heading", { level: 1, name: "Studio" })).toBeTruthy();
  expect(screen.queryByRole("tab", { name: /V2 Breakout/iu })).toBeNull();

  fireEvent.click(await screen.findByRole("button", { name: /Open V2 Same-Day Studio/iu }));
  await waitFor(() => {
    expect(getShowAllTools()).toBe(true);
    expect(screen.getByRole("tab", { name: /V2 Breakout/iu })).toBeTruthy();
  });

  resetStageVisibilityStore();
  act(() => {
    dispatchAgentUiCommand(
      makeUiEnvelope("s0-mode-v2", "set_context", { mode: "studio_mode", value: "v2_studio" }),
    );
  });
  await waitFor(() => {
    expect(getShowAllTools()).toBe(true);
    expect(screen.getByRole("tab", { name: /V2 Breakout/iu })).toBeTruthy();
  });
}

describe("ENG-24 rework regressions — Stage 1 & Stage 2 stageTier preservation", () => {
  const originalEventSource = globalThis.EventSource;
  beforeEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", MockBridgeEventSource);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", originalEventSource);
  });

  it("keeps showAllTools=false for Stage 1 when staging hooks or calibration_step", async () => {
    await runStage1HooksAndCalibrationChecks();
    expect(getShowAllTools()).toBe(false);
  });

  it("keeps showAllTools=false for Stage 2 when staging visual_canvas chart", async () => {
    mockStageBridgeFetch({ followerCount: 2500, stageTier: "stage_2_winners" });
    renderAppAtRoute("/studio");
    expect(await screen.findByRole("heading", { level: 1, name: "Studio" })).toBeTruthy();
    act(() => {
      dispatchAgentUiCommand(
        makeUiEnvelope("s2-chart", "stage_studio", {
          target: "chart",
          chartAssetId: "before_after",
          title: "Stage 2 Chart",
        }),
      );
    });
    expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();
    expect(getShowAllTools()).toBe(false);
  });
});

describe("ENG-24 rework regressions — Stage 0 auto-reveal navigation", () => {
  const originalEventSource = globalThis.EventSource;
  beforeEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", MockBridgeEventSource);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetStageVisibilityStore();
    resetAgentUiBridgeStore();
    MockBridgeEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", originalEventSource);
  });

  it("auto-reveals V2 Studio via breakout banner button and studio_mode context in Stage 0", async () => {
    await runStage0V2AutoRevealChecks();
    expect(getShowAllTools()).toBe(true);
  });

  it("auto-reveals hidden route when clicking an agent toast route action in Stage 0", async () => {
    mockStageBridgeFetch({ followerCount: 67, stageTier: "stage_0_foundation" });
    const { router } = renderAppAtRoute("/");
    expect(await screen.findByTestId("stage-mission-card")).toBeTruthy();
    act(() => {
      dispatchAgentUiCommand(
        makeUiEnvelope("s0-toast-lab", "notify", {
          tone: "info",
          title: "Open Lab Repair",
          action: { label: "Go to Lab", route: "/lab" },
        }),
      );
    });
    fireEvent.click(await screen.findByRole("button", { name: "Go to Lab" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/lab");
      expect(getShowAllTools()).toBe(true);
    });
    expect(
      within(screen.getByRole("navigation", { name: "Workspaces" })).getByRole("link", {
        name: /Lab/iu,
      }),
    ).toBeTruthy();
  });
});
