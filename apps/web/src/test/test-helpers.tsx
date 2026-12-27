import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render } from "@testing-library/react";
import type { createAgent } from "@ui-sdk/react/agent";

export function setFieldValue(element: HTMLElement, value: string): void {
  fireEvent.input(element, { target: { value } });
}

export function readInputValue(element: HTMLElement): string {
  return element instanceof HTMLInputElement ? element.value : "";
}

export function extractUrl(input: RequestInfo | URL): string {
  return typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
}

export function parseJsonBody(body: BodyInit | null | undefined): Record<string, unknown> {
  if (typeof body !== "string") {
    return {};
  }
  const parsed: unknown = JSON.parse(body);
  return typeof parsed === "object" && parsed !== null ? { ...parsed } : {};
}

export function getActiveAgentEntries(agent: ReturnType<typeof createAgent>) {
  return agent
    .snapshot()
    .filter(
      (entry) =>
        entry.offPage !== true && entry.component !== "more" && entry.component !== "closed",
    );
}
import { THIRTY_DAY_QUESTS, evaluateMonthFocusGuard, evaluateReplyCap } from "@x-guru/core";
import type { ReactNode } from "react";
import type {
  AccountProfileDto,
  CredentialsStatusDto,
  DailySprintDto,
  LiveSnapshotDto,
  ProfileResponseDto,
  QuestListResponseDto,
  TodayResponseDto,
  XApiStatusDto,
} from "../lib";
import { routeTree } from "../routeTree.gen";

export function makeProfile(overrides: Partial<AccountProfileDto> = {}): AccountProfileDto {
  return {
    id: "default",
    handle: "builder_demo",
    planTier: "premium_plus",
    followerCount: 67,
    verifiedFollowerCount: 12,
    bio: "Sharing daily notes and charts while building software in public.",
    avatarPath: null,
    pinnedPostId: null,
    offlineAnchor: "Close X after 60 minutes and walk outside.",
    currentStage: "pre_1k",
    xApiEnabled: false,
    dailyCreditBudget: 25,
    availabilityWindowsJson: [
      { label: "Morning Sprint", startTime: "08:00", durationMinutes: 120 },
    ],
    createdAt: "2026-12-26T00:00:00.000Z",
    updatedAt: "2026-12-26T00:00:00.000Z",
    ...overrides,
  };
}

export function makeCredentials(
  overrides: Partial<CredentialsStatusDto> = {},
): CredentialsStatusDto {
  return {
    credentialsPath: "/tmp/xguru/credentials.json",
    hasXApiBearerToken: false,
    hasXApiUserToken: false,
    maskedBearerToken: null,
    maskedUserToken: null,
    ...overrides,
  };
}

export function makeProfileResponse(
  profileOverrides: Partial<AccountProfileDto> = {},
  credOverrides: Partial<CredentialsStatusDto> = {},
  responseOverrides: Partial<ProfileResponseDto> = {},
): ProfileResponseDto {
  const profile = makeProfile(profileOverrides);
  const credentials = makeCredentials({
    hasXApiBearerToken: true,
    maskedBearerToken: "****mock",
    ...credOverrides,
  });
  return {
    profile,
    topics: [],
    credentials,
    xApiConfigured: credentials.hasXApiBearerToken || credentials.hasXApiUserToken,
    hasSyncedProfile: true,
    lastXSyncAt: "2026-12-26T12:00:00.000Z",
    stageTier: "stage_3_scale",
    ...responseOverrides,
  };
}

export function makeXApiStatus(overrides: Partial<XApiStatusDto> = {}): XApiStatusDto {
  return {
    xApiEnabled: false,
    dailyCreditBudget: 25,
    usageToday: {
      ledgerDate: "2026-12-26",
      totalCalls: 0,
      billedCalls: 0,
      cacheHits: 0,
      billedUnits: 0,
    },
    remainingBudget: 25,
    cacheStats: { totalEntries: 0, freshEntries: 0, expiredEntries: 0 },
    credentials: makeCredentials(),
    ...overrides,
  };
}

export function makeLiveSnapshot(overrides: Partial<LiveSnapshotDto> = {}): LiveSnapshotDto {
  return {
    timestamp: "2026-12-26T12:00:00.000Z",
    xApiEnabled: false,
    activeAuditions: [],
    breakoutAlerts: [],
    dailyReplyCap: { replyDate: "2026-12-26", count: 14, capStatus: "ok" },
    expiredScratchCount: 0,
    ...overrides,
  };
}

export function makeSprint(overrides: Partial<DailySprintDto> = {}): DailySprintDto {
  return {
    id: "sprint-1",
    sprintDate: "2026-12-26",
    block1Completed: false,
    block2Completed: false,
    block3Completed: false,
    slotsJson: {
      readAndSaveDone: false,
      writeTwoPostsDone: false,
      quoteClimbingDone: false,
      answerAndFiveRepliesDone: false,
      dailyLogDone: false,
      tomorrowThreeLinesDone: false,
    },
    followersSnapshot: null,
    bestPostId: null,
    oneStrangeThing: null,
    tomorrowThreeLinesJson: ["Why $12 coffee beat $200 ads"],
    offlineAnchorCompleted: false,
    ...overrides,
  };
}

export function makeQuestListResponse(
  completedDays: readonly number[] = [1],
): QuestListResponseDto {
  const completedSet = new Set(completedDays);
  const days = THIRTY_DAY_QUESTS.map((def) => ({
    dayNumber: def.day,
    phase: def.phase,
    status: completedSet.has(def.day) ? ("completed" as const) : ("pending" as const),
    notes: null,
    evidencePostId: null,
    completedAt: completedSet.has(def.day) ? "2026-12-26T08:00:00.000Z" : null,
    updatedAt: "2026-12-26T08:00:00.000Z",
    definition: def,
  }));
  const nextDef = THIRTY_DAY_QUESTS.find((d) => !completedSet.has(d.day));
  return {
    summary: {
      completedCount: completedSet.size,
      totalDays: 30,
      completionPercent: (completedSet.size / 30) * 100,
      isComplete: completedSet.size === 30,
      nextDay: nextDef,
      currentPhase: nextDef?.phase ?? "ride_it",
    },
    days,
  };
}

function makeDefaultTodayExtras() {
  return {
    replyPace: {
      cap: evaluateReplyCap(14),
      pace: {
        status: "ok" as const,
        secondsSinceLastReply: 45,
        repliesInWindow: 1,
        cooldownMs: 0,
        message: "Reading pace looks human and steady.",
      },
    },
    recentPosts: [
      {
        id: "post-best-1",
        bodyPreview: "Measured 68% higher replies when switching to concrete numbers.",
        views: 420,
        likes: 21,
        replies: 8,
        bookmarks: 14,
        publishedAt: "2026-12-26T09:00:00.000Z",
        shape: "list",
        seriesName: "Builder Notes",
      },
    ],
    monthFocus: {
      accountAgeDays: 12,
      totalPostsInWindow: 10,
      seriesPostsInWindow: 8,
      winningShapePostsInWindow: 8,
      topShape: "list",
      evaluation: evaluateMonthFocusGuard({
        accountAgeDays: 12,
        totalPostsInWindow: 10,
        seriesPostsInWindow: 8,
        winningShapePostsInWindow: 8,
      }),
    },
  };
}

export function makeTodayResponse(overrides: Partial<TodayResponseDto> = {}): TodayResponseDto {
  return {
    sprint: makeSprint(),
    questSummary: makeQuestListResponse([1]).summary,
    live: makeLiveSnapshot(),
    expiredScratch: [],
    selfQuoteDue: [],
    ...makeDefaultTodayExtras(),
    ...overrides,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

export function renderWithQuery(ui: ReactNode) {
  const queryClient = createTestQueryClient();
  return {
    queryClient,
    ...render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>),
  };
}

export function renderAppAtRoute(initialPath: string) {
  const queryClient = createTestQueryClient();
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const router = createRouter({ routeTree, history });
  return {
    queryClient,
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}
