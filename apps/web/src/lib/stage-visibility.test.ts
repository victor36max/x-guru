import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeProfileResponse } from "../test/test-helpers";
import type { ProfileResponseDto } from "./api-types";
import {
  ALL_LAB_TABS,
  ALL_RADAR_TABS,
  ALL_STUDIO_TABS,
  ALL_VAULT_TABS,
  ALL_WORKSPACES,
  STAGE_METADATA,
  STAGE_VISIBILITY_MAP,
  countHiddenTabs,
  countHiddenWorkspaces,
  formatStageTierBadge,
  getVisibleTabs,
  isRouteVisible,
  isTabVisible,
  isWorkspaceVisible,
  resolveActiveVisibleTab,
  resolveStageTier,
  shouldShowBootSkeleton,
  shouldShowOnboardingGate,
} from "./stage-visibility";
import {
  ONBOARDING_BYPASSED_STORAGE_KEY,
  SHOW_ALL_TOOLS_STORAGE_KEY,
  ensureToolVisibleForNavigation,
  getOnboardingBypassed,
  getShowAllTools,
  resetStageVisibilityStore,
  setOnboardingBypassed,
  setShowAllTools,
  syncStageUiStoreFromStorage,
} from "./stage-visibility-store";

describe("stage-visibility Stage 0 and Stage 1 rules", () => {
  it("maps stage_0_foundation (0-99) to zero-overwhelm workspaces and sub-tabs", () => {
    expect(isWorkspaceVisible("today", "stage_0_foundation", false)).toBe(true);
    expect(isWorkspaceVisible("studio", "stage_0_foundation", false)).toBe(true);
    expect(isWorkspaceVisible("radar", "stage_0_foundation", false)).toBe(true);
    expect(isWorkspaceVisible("vault", "stage_0_foundation", false)).toBe(true);
    expect(isWorkspaceVisible("settings", "stage_0_foundation", false)).toBe(true);
    expect(isWorkspaceVisible("lab", "stage_0_foundation", false)).toBe(false);
    expect(isWorkspaceVisible("calibration", "stage_0_foundation", false)).toBe(false);

    expect(getVisibleTabs("studio", "stage_0_foundation", false)).toStrictEqual([
      "composer",
      "intro",
      "list_cleaner",
    ]);
    expect(getVisibleTabs("radar", "stage_0_foundation", false)).toStrictEqual(["rooms"]);
    expect(getVisibleTabs("vault", "stage_0_foundation", false)).toStrictEqual([
      "identity",
      "interview",
      "stories",
    ]);
    expect(getVisibleTabs("lab", "stage_0_foundation", false)).toStrictEqual([]);
    expect(STAGE_VISIBILITY_MAP.stage_0_foundation.showFullTodayCockpit).toBe(false);
    expect(countHiddenWorkspaces("stage_0_foundation")).toBe(2);
    expect(countHiddenTabs("studio", "stage_0_foundation")).toBe(6);
    expect(countHiddenTabs("radar", "stage_0_foundation")).toBe(2);
    expect(countHiddenTabs("vault", "stage_0_foundation")).toBe(1);
    expect(countHiddenTabs("lab", "stage_0_foundation")).toBe(5);
  });

  it("unlocks Stage 1 (100-999) sprint, hook lab, matrix, moving trains, and calibration", () => {
    expect(isWorkspaceVisible("calibration", "stage_1_signal", false)).toBe(true);
    expect(isWorkspaceVisible("lab", "stage_1_signal", false)).toBe(false);
    expect(getVisibleTabs("studio", "stage_1_signal", false)).toStrictEqual([
      "composer",
      "hooks",
      "intro",
      "list_cleaner",
      "queue",
    ]);
    expect(getVisibleTabs("radar", "stage_1_signal", false)).toStrictEqual(ALL_RADAR_TABS);
    expect(getVisibleTabs("vault", "stage_1_signal", false)).toStrictEqual(ALL_VAULT_TABS);
    expect(getVisibleTabs("lab", "stage_1_signal", false)).toStrictEqual([]);
    expect(STAGE_VISIBILITY_MAP.stage_1_signal.showFullTodayCockpit).toBe(true);
    expect(countHiddenWorkspaces("stage_1_signal")).toBe(1);
  });
});

describe("stage-visibility Stage 2, Stage 3, and Show all tools override", () => {
  it("unlocks Stage 2 (1K-10K) Visual Canvas, V2, Multiplier, and Lab Batches/Funnels/Repair", () => {
    expect(isWorkspaceVisible("lab", "stage_2_winners", false)).toBe(true);
    expect(getVisibleTabs("studio", "stage_2_winners", false)).toStrictEqual(ALL_STUDIO_TABS);
    expect(getVisibleTabs("radar", "stage_2_winners", false)).toStrictEqual(ALL_RADAR_TABS);
    expect(getVisibleTabs("vault", "stage_2_winners", false)).toStrictEqual(ALL_VAULT_TABS);
    expect(getVisibleTabs("lab", "stage_2_winners", false)).toStrictEqual([
      "batches",
      "funnels",
      "repair",
    ]);
    expect(countHiddenWorkspaces("stage_2_winners")).toBe(0);
    expect(countHiddenTabs("lab", "stage_2_winners")).toBe(2);
  });

  it("unlocks full cockpit automatically at Stage 3 (10K+)", () => {
    for (const ws of ALL_WORKSPACES) {
      expect(isWorkspaceVisible(ws, "stage_3_scale", false)).toBe(true);
    }
    expect(getVisibleTabs("studio", "stage_3_scale", false)).toStrictEqual(ALL_STUDIO_TABS);
    expect(getVisibleTabs("radar", "stage_3_scale", false)).toStrictEqual(ALL_RADAR_TABS);
    expect(getVisibleTabs("vault", "stage_3_scale", false)).toStrictEqual(ALL_VAULT_TABS);
    expect(getVisibleTabs("lab", "stage_3_scale", false)).toStrictEqual(ALL_LAB_TABS);
    expect(countHiddenWorkspaces("stage_3_scale")).toBe(0);
    expect(countHiddenTabs("lab", "stage_3_scale")).toBe(0);
  });

  it("overrides all stage gates when Show all tools is true", () => {
    for (const ws of ALL_WORKSPACES) {
      expect(isWorkspaceVisible(ws, "stage_0_foundation", true)).toBe(true);
    }
    expect(isRouteVisible("/lab", "stage_0_foundation", false)).toBe(false);
    expect(isRouteVisible("/lab", "stage_0_foundation", true)).toBe(true);
    expect(getVisibleTabs("studio", "stage_0_foundation", true)).toStrictEqual(ALL_STUDIO_TABS);
    expect(getVisibleTabs("radar", "stage_0_foundation", true)).toStrictEqual(ALL_RADAR_TABS);
    expect(getVisibleTabs("vault", "stage_0_foundation", true)).toStrictEqual(ALL_VAULT_TABS);
    expect(getVisibleTabs("lab", "stage_0_foundation", true)).toStrictEqual(ALL_LAB_TABS);
    expect(isTabVisible("studio", "visual_canvas", "stage_0_foundation", false)).toBe(false);
    expect(isTabVisible("studio", "visual_canvas", "stage_0_foundation", true)).toBe(true);
  });
});

function checkGate(
  profileData: ProfileResponseDto | undefined,
  currentPath: string,
  onboardingBypassed: boolean,
  onboardingInProgress: boolean,
) {
  return shouldShowOnboardingGate({
    profileData,
    currentPath,
    onboardingBypassed,
    onboardingInProgress,
  });
}

describe("stage-visibility helpers and onboarding gate predicate", () => {
  it("resolves active visible tab fallback, stage tier, and badges cleanly", () => {
    const missingProfile: ProfileResponseDto | undefined = undefined;
    expect(resolveActiveVisibleTab("radar", "trains", "stage_0_foundation", false)).toBe("rooms");
    expect(resolveActiveVisibleTab("radar", "trains", "stage_0_foundation", true)).toBe("trains");
    expect(resolveActiveVisibleTab("lab", "batches", "stage_0_foundation", false)).toBe("batches");
    expect(resolveActiveVisibleTab("studio", "v2_studio", "stage_0_foundation", false)).toBe(
      "composer",
    );
    expect(formatStageTierBadge("stage_0_foundation")).toBe(
      STAGE_METADATA.stage_0_foundation.badge,
    );
    expect(formatStageTierBadge("stage_3_scale")).toBe("Stage 3 · 10K+");
    expect(resolveStageTier(missingProfile)).toBe("stage_0_foundation");
    expect(
      resolveStageTier(makeProfileResponse({ followerCount: 450 }, {}, { stageTier: undefined })),
    ).toBe("stage_1_signal");
    expect(
      resolveStageTier(
        makeProfileResponse({ followerCount: 67 }, {}, { stageTier: "stage_2_winners" }),
      ),
    ).toBe("stage_2_winners");
  });

  it("evaluates shouldShowOnboardingGate across unsynced, synced, /settings, bypass, and in-progress", () => {
    const unsynced = makeProfileResponse(
      {},
      { hasXApiBearerToken: false, maskedBearerToken: null },
      { xApiConfigured: false, hasSyncedProfile: false, lastXSyncAt: null },
    );
    const synced = makeProfileResponse();
    expect(checkGate(unsynced, "/", false, false)).toBe(true);
    expect(checkGate(unsynced, "/settings", false, false)).toBe(false);
    expect(checkGate(unsynced, "/", true, false)).toBe(false);
    expect(checkGate(synced, "/", false, false)).toBe(false);
    expect(checkGate(synced, "/", false, true)).toBe(true);
  });
});

describe("shouldShowBootSkeleton predicate", () => {
  it("prevents cold-boot shell flash except on /settings, bypassed, or in-progress", () => {
    expect(
      shouldShowBootSkeleton({
        isLoadingProfile: true,
        currentPath: "/",
        onboardingBypassed: false,
        onboardingInProgress: false,
      }),
    ).toBe(true);
    expect(
      shouldShowBootSkeleton({
        isLoadingProfile: false,
        currentPath: "/",
        onboardingBypassed: false,
        onboardingInProgress: false,
      }),
    ).toBe(false);
    expect(
      shouldShowBootSkeleton({
        isLoadingProfile: true,
        currentPath: "/settings",
        onboardingBypassed: false,
        onboardingInProgress: false,
      }),
    ).toBe(false);
    expect(
      shouldShowBootSkeleton({
        isLoadingProfile: true,
        currentPath: "/",
        onboardingBypassed: true,
        onboardingInProgress: false,
      }),
    ).toBe(false);
    expect(
      shouldShowBootSkeleton({
        isLoadingProfile: true,
        currentPath: "/",
        onboardingBypassed: false,
        onboardingInProgress: true,
      }),
    ).toBe(false);
  });
});

describe("stage-visibility-store persistence & agent auto-reveal", () => {
  beforeEach(() => {
    resetStageVisibilityStore();
  });
  afterEach(() => {
    resetStageVisibilityStore();
  });

  it("persists showAllTools and onboardingBypassed to localStorage and syncs from storage", () => {
    expect(getShowAllTools()).toBe(false);
    expect(getOnboardingBypassed()).toBe(false);

    setShowAllTools(true);
    setOnboardingBypassed(true);
    expect(window.localStorage.getItem(SHOW_ALL_TOOLS_STORAGE_KEY)).toBe("true");
    expect(window.localStorage.getItem(ONBOARDING_BYPASSED_STORAGE_KEY)).toBe("true");
    expect(getShowAllTools()).toBe(true);
    expect(getOnboardingBypassed()).toBe(true);

    window.localStorage.removeItem(SHOW_ALL_TOOLS_STORAGE_KEY);
    syncStageUiStoreFromStorage();
    expect(getShowAllTools()).toBe(false);
  });

  it("auto-reveals hidden workspaces or tabs when ensureToolVisibleForNavigation targets them", () => {
    expect(ensureToolVisibleForNavigation("/studio", "intro", "stage_0_foundation")).toBe(false);
    expect(getShowAllTools()).toBe(false);

    expect(ensureToolVisibleForNavigation("/studio", "visual_canvas", "stage_0_foundation")).toBe(
      true,
    );
    expect(getShowAllTools()).toBe(true);
    expect(ensureToolVisibleForNavigation("/lab", "repair", "stage_0_foundation")).toBe(false);

    resetStageVisibilityStore();
    expect(ensureToolVisibleForNavigation("/lab", undefined, "stage_0_foundation")).toBe(true);
    expect(getShowAllTools()).toBe(true);
  });
});
