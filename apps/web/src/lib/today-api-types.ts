import type {
  DailySprintSlots,
  MonthFocusGuardResult,
  MutualCircleEvaluation,
  QuestDayDefinition,
  QuestDayStatus,
  QuestPhaseId,
  QuestProgressSummary,
  ReplyCapEvaluation,
  ReplyPaceEvaluation,
  ReplyScaffoldId,
  SmallAccountAuditionStatus,
  V2BreakoutEvaluation,
  WeeklyTopBookmarksResult,
} from "@x-guru/core";

export interface ImportedPostDto {
  readonly id: string;
  readonly xPostId?: string | null;
  readonly body: string;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly publishedAt: string | null;
}

export interface LiveAuditionItemDto {
  readonly postId: string;
  readonly bodyPreview: string;
  readonly publishedAt: string;
  readonly auditionEndsAt: string;
  readonly views: number;
  readonly audition: SmallAccountAuditionStatus;
}

export interface LiveSnapshotDto {
  readonly timestamp: string;
  readonly xApiEnabled: boolean;
  readonly activeAuditions: readonly LiveAuditionItemDto[];
  readonly breakoutAlerts: readonly V2BreakoutEvaluation[];
  readonly dailyReplyCap: {
    readonly replyDate: string;
    readonly count: number;
    readonly capStatus: "ok" | "amber" | "friction";
  };
  readonly expiredScratchCount: number;
}

export interface DailySprintDto {
  readonly id: string;
  readonly sprintDate: string;
  readonly block1Completed: boolean;
  readonly block2Completed: boolean;
  readonly block3Completed: boolean;
  readonly slotsJson: DailySprintSlots;
  readonly followersSnapshot: number | null;
  readonly bestPostId: string | null;
  readonly oneStrangeThing: string | null;
  readonly tomorrowThreeLinesJson: readonly string[];
  readonly offlineAnchorCompleted: boolean;
}

export interface TodayReplyPaceDto {
  readonly cap: ReplyCapEvaluation;
  readonly pace: ReplyPaceEvaluation;
}

export interface TodayRecentPostDto {
  readonly id: string;
  readonly bodyPreview: string;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly publishedAt: string | null;
  readonly shape: string | null;
  readonly seriesName: string | null;
}

export interface TodayMonthFocusDto {
  readonly accountAgeDays: number;
  readonly totalPostsInWindow: number;
  readonly seriesPostsInWindow: number;
  readonly winningShapePostsInWindow: number;
  readonly topShape: string | null;
  readonly evaluation: MonthFocusGuardResult;
}

export interface TodayResponseDto {
  readonly sprint: DailySprintDto;
  readonly questSummary: QuestProgressSummary;
  readonly live: LiveSnapshotDto;
  readonly expiredScratch: readonly ImportedPostDto[];
  readonly selfQuoteDue: readonly ImportedPostDto[];
  readonly mutualCircle?: MutualCircleEvaluation;
  readonly topBookmarks?: WeeklyTopBookmarksResult;
  readonly replyPace?: TodayReplyPaceDto;
  readonly recentPosts?: readonly TodayRecentPostDto[];
  readonly monthFocus?: TodayMonthFocusDto;
}

export interface UpdateSprintPayload {
  readonly sprintDate?: string;
  readonly block1Completed?: boolean;
  readonly block2Completed?: boolean;
  readonly block3Completed?: boolean;
  readonly slotsJson?: DailySprintSlots;
  readonly followersSnapshot?: number | null;
  readonly bestPostId?: string | null;
  readonly oneStrangeThing?: string | null;
  readonly tomorrowThreeLinesJson?: readonly string[];
  readonly offlineAnchorCompleted?: boolean;
}

export interface QuestDayRecordDto {
  readonly dayNumber: number;
  readonly phase: QuestPhaseId;
  readonly status: QuestDayStatus;
  readonly notes: string | null;
  readonly evidencePostId: string | null;
  readonly completedAt: string | null;
  readonly updatedAt: string;
  readonly definition: QuestDayDefinition | null;
}

export interface QuestListResponseDto {
  readonly summary: QuestProgressSummary;
  readonly days: readonly QuestDayRecordDto[];
}

export interface UpdateQuestDayPayload {
  readonly status: QuestDayStatus;
  readonly notes?: string | null;
}

export interface LogQuickReplyPayload {
  readonly targetHandle: string;
  readonly replyBody: string;
  readonly scaffoldUsed?: ReplyScaffoldId | null;
  readonly isMutual?: boolean;
  readonly isStrangerRoom?: boolean;
}

export interface LogQuickReplyResponseDto {
  readonly dailyCount: number;
  readonly capStatus: "ok" | "amber" | "friction";
}

export interface UpdatePostMetricsPayload {
  readonly views?: number;
  readonly likes?: number;
  readonly replies?: number;
  readonly bookmarks?: number;
}
