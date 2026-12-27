import { type StageTier, deriveStageTier } from "@x-guru/core";
import type { AgentUiRoute } from "./agent-ui-bridge-types";
import type { ProfileResponseDto } from "./api-types";

export type StageWorkspaceId =
  | "today"
  | "studio"
  | "radar"
  | "vault"
  | "lab"
  | "calibration"
  | "settings";
export type StudioStageTabId =
  | "composer"
  | "hooks"
  | "intro"
  | "list_cleaner"
  | "visual_canvas"
  | "story_series"
  | "v2_studio"
  | "multiplier"
  | "queue";
export type RadarStageTabId = "trains" | "rooms" | "why";
export type VaultStageTabId = "interview" | "stories" | "identity" | "matrix";
export type LabStageTabId = "batches" | "funnels" | "repair" | "health" | "monetization";
export type TabbedWorkspaceId = "studio" | "radar" | "vault" | "lab";

export interface TabbedWorkspaceTabMap {
  readonly studio: StudioStageTabId;
  readonly radar: RadarStageTabId;
  readonly vault: VaultStageTabId;
  readonly lab: LabStageTabId;
}

export interface StageMetadata {
  readonly tier: StageTier;
  readonly badge: string;
  readonly shortLabel: string;
  readonly title: string;
  readonly followerRange: string;
  readonly missionHeadline: string;
  readonly whatWins: string;
}

export interface StageVisibilityConfig {
  readonly workspaces: readonly StageWorkspaceId[];
  readonly tabs: { readonly [K in TabbedWorkspaceId]: readonly TabbedWorkspaceTabMap[K][] };
  readonly showFullTodayCockpit: boolean;
  readonly showIdleAuditionPill: boolean;
}

export const ALL_WORKSPACES: readonly StageWorkspaceId[] = [
  "today",
  "studio",
  "radar",
  "vault",
  "lab",
  "calibration",
  "settings",
];
export const ALL_STUDIO_TABS: readonly StudioStageTabId[] = [
  "composer",
  "hooks",
  "intro",
  "list_cleaner",
  "visual_canvas",
  "story_series",
  "v2_studio",
  "multiplier",
  "queue",
];
export const ALL_RADAR_TABS: readonly RadarStageTabId[] = ["trains", "rooms", "why"];
export const ALL_VAULT_TABS: readonly VaultStageTabId[] = [
  "interview",
  "stories",
  "identity",
  "matrix",
];
export const ALL_LAB_TABS: readonly LabStageTabId[] = [
  "batches",
  "funnels",
  "repair",
  "health",
  "monetization",
];

export const ROUTE_TO_WORKSPACE: Readonly<Record<AgentUiRoute, StageWorkspaceId>> = {
  "/": "today",
  "/studio": "studio",
  "/radar": "radar",
  "/vault": "vault",
  "/lab": "lab",
  "/calibration": "calibration",
  "/settings": "settings",
};

export const STAGE_METADATA: Readonly<Record<StageTier, StageMetadata>> = {
  stage_0_foundation: {
    tier: "stage_0_foundation",
    badge: "Stage 0 · 0–99",
    shortLabel: "0–99 Foundation",
    title: "Foundation",
    followerRange: "0–99 followers",
    missionHeadline: "Get a clear face, lock 3 topics, and meet strangers one question at a time.",
    whatWins:
      "At 0–99 followers, nobody knows you yet. Win with a 2-second profile match, a sharp 4-line intro, daily Stranger Room replies (Read → Follow → 1 Question), and real stories from your life.",
  },
  stage_1_signal: {
    tier: "stage_1_signal",
    badge: "Stage 1 · 100–999",
    shortLabel: "100–999 First Signal",
    title: "First Signal",
    followerRange: "100–999 followers",
    missionHeadline: "Run the 60-min 20/20/20 loop, test 3×10 shapes, and pass the 200-view door.",
    whatWins:
      "At 100–999 followers, repeatable hook craft and daily rhythm create your first signal. Run the 60-minute sprint, draft 5 hooks per post, ride <2h Moving-Train quotes, and fill your 3×10 matrix.",
  },
  stage_2_winners: {
    tier: "stage_2_winners",
    badge: "Stage 2 · 1K–10K",
    shortLabel: "1K–10K Repeating Winners",
    title: "Repeating Winners & V2 Engine",
    followerRange: "1,000–9,999 followers",
    missionHeadline: "Double down on winning shapes, ship same-day V2s, and diagnose in batches.",
    whatWins:
      "At 1K–10K followers, repeatability beats luck. Turn winners into 2,000×2,000px visual cards, ship same-day V2 breakouts (>=5x median), multiply 1 idea into 5 posts, and diagnose in batches of 30.",
  },
  stage_3_scale: {
    tier: "stage_3_scale",
    badge: "Stage 3 · 10K+",
    shortLabel: "10K+ Scale & Health",
    title: "Scale, Health & Monetization",
    followerRange: "10,000+ followers",
    missionHeadline: "Full operating cockpit—protect account health, resurrect winners, and scale.",
    whatWins:
      "At 10K+ followers, every lever is unlocked: weekly 5-Number Health & Shadowban audits, Second-Chance Resurrection Queue, Batch-of-30 retros, and Creator Studio monetization funnels.",
  },
};

const ALL_TABS_BY_WORKSPACE: {
  readonly [K in TabbedWorkspaceId]: readonly TabbedWorkspaceTabMap[K][];
} = {
  studio: ALL_STUDIO_TABS,
  radar: ALL_RADAR_TABS,
  vault: ALL_VAULT_TABS,
  lab: ALL_LAB_TABS,
};

export const STAGE_VISIBILITY_MAP: Readonly<Record<StageTier, StageVisibilityConfig>> = {
  stage_0_foundation: {
    workspaces: ["today", "studio", "radar", "vault", "settings"],
    tabs: {
      studio: ["composer", "intro", "list_cleaner"],
      radar: ["rooms"],
      vault: ["identity", "interview", "stories"],
      lab: [],
    },
    showFullTodayCockpit: false,
    showIdleAuditionPill: false,
  },
  stage_1_signal: {
    workspaces: ["today", "studio", "radar", "vault", "calibration", "settings"],
    tabs: {
      studio: ["composer", "hooks", "intro", "list_cleaner", "queue"],
      radar: ["trains", "rooms", "why"],
      vault: ["interview", "stories", "identity", "matrix"],
      lab: [],
    },
    showFullTodayCockpit: true,
    showIdleAuditionPill: true,
  },
  stage_2_winners: {
    workspaces: ALL_WORKSPACES,
    tabs: {
      studio: ALL_STUDIO_TABS,
      radar: ALL_RADAR_TABS,
      vault: ALL_VAULT_TABS,
      lab: ["batches", "funnels", "repair"],
    },
    showFullTodayCockpit: true,
    showIdleAuditionPill: true,
  },
  stage_3_scale: {
    workspaces: ALL_WORKSPACES,
    tabs: {
      studio: ALL_STUDIO_TABS,
      radar: ALL_RADAR_TABS,
      vault: ALL_VAULT_TABS,
      lab: ALL_LAB_TABS,
    },
    showFullTodayCockpit: true,
    showIdleAuditionPill: true,
  },
};

export function resolveStageTier(profileData: ProfileResponseDto | undefined): StageTier {
  return profileData?.stageTier ?? deriveStageTier(profileData?.profile.followerCount ?? 0);
}

export function formatStageTierBadge(tier: StageTier): string {
  return STAGE_METADATA[tier].badge;
}

export function isWorkspaceVisible(
  ws: StageWorkspaceId,
  stage: StageTier,
  showAll: boolean,
): boolean {
  return (
    showAll ||
    ws === "settings" ||
    ws === "today" ||
    STAGE_VISIBILITY_MAP[stage].workspaces.includes(ws)
  );
}

export function isRouteVisible(route: AgentUiRoute, stage: StageTier, showAll: boolean): boolean {
  return isWorkspaceVisible(ROUTE_TO_WORKSPACE[route], stage, showAll);
}

export function getVisibleTabs<W extends TabbedWorkspaceId>(
  workspace: W,
  stage: StageTier,
  showAllTools: boolean,
): readonly TabbedWorkspaceTabMap[W][] {
  return showAllTools
    ? ALL_TABS_BY_WORKSPACE[workspace]
    : STAGE_VISIBILITY_MAP[stage].tabs[workspace];
}

export function isTabVisible(
  ws: TabbedWorkspaceId,
  tab: string,
  stage: StageTier,
  showAll: boolean,
): boolean {
  return (getVisibleTabs(ws, stage, showAll) as readonly string[]).includes(tab);
}

export function resolveActiveVisibleTab<W extends TabbedWorkspaceId>(
  workspace: W,
  currentTab: TabbedWorkspaceTabMap[W],
  stage: StageTier,
  showAllTools: boolean,
): TabbedWorkspaceTabMap[W] {
  const visible = getVisibleTabs(workspace, stage, showAllTools);
  return visible.length === 0 || visible.includes(currentTab)
    ? currentTab
    : (visible[0] ?? currentTab);
}

export function countHiddenWorkspaces(stage: StageTier): number {
  return ALL_WORKSPACES.length - STAGE_VISIBILITY_MAP[stage].workspaces.length;
}

export function countHiddenTabs(workspace: TabbedWorkspaceId, stage: StageTier): number {
  return Math.max(
    0,
    getVisibleTabs(workspace, stage, true).length - getVisibleTabs(workspace, stage, false).length,
  );
}

export function shouldShowBootSkeleton(p: {
  readonly isLoadingProfile: boolean;
  readonly currentPath: string;
  readonly onboardingBypassed: boolean;
  readonly onboardingInProgress: boolean;
}): boolean {
  if (p.currentPath.startsWith("/settings") || p.onboardingBypassed || p.onboardingInProgress) {
    return false;
  }
  return p.isLoadingProfile;
}

export function shouldShowOnboardingGate(params: {
  readonly profileData: ProfileResponseDto | undefined;
  readonly currentPath: string;
  readonly onboardingBypassed: boolean;
  readonly onboardingInProgress: boolean;
}): boolean {
  if (params.currentPath.startsWith("/settings") || params.onboardingBypassed) {
    return false;
  }
  if (params.onboardingInProgress) {
    return true;
  }
  if (params.profileData === undefined) {
    return false;
  }
  const configured =
    params.profileData.xApiConfigured ??
    (params.profileData.credentials.hasXApiBearerToken ||
      params.profileData.credentials.hasXApiUserToken);
  const synced =
    params.profileData.hasSyncedProfile ??
    (params.profileData.lastXSyncAt !== undefined && params.profileData.lastXSyncAt !== null);
  return !configured || !synced;
}
