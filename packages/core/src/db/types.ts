import type { ExperimentStatus } from "../rules/analytics/experiments.js";
import type { RepairRowKey } from "../rules/analytics/repair.js";

export type { ExperimentStatus, RepairRowKey };

export const PLAN_TIERS = ["free", "premium", "premium_plus"] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export const ACCOUNT_STAGES = ["pre_1k", "1k_10k", "10k_plus"] as const;
export type AccountStage = (typeof ACCOUNT_STAGES)[number];

export const TOPIC_PILLAR_CATEGORIES = ["money", "love", "arguing", "custom"] as const;
export type TopicPillarCategory = (typeof TOPIC_PILLAR_CATEGORIES)[number];

export const INTERVIEW_STATUSES = ["in_progress", "completed"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const POST_STATUSES = ["scratch_24h", "spaced_queue", "published", "archived"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const POST_KINDS = [
  "original",
  "quote",
  "v2",
  "self_quote",
  "intro",
  "lets_connect",
] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const POST_SHAPES = [
  "list",
  "two_answer_question",
  "before_after",
  "photo_one_line",
  "ranking",
  "tiny_story_dialogue",
  "table",
  "wrong_instruction",
  "price_breakdown",
  "letter",
  "quadrant_chart",
  "other",
] as const;
export type PostShape = (typeof POST_SHAPES)[number];

export const HOOK_ARCHETYPES = [
  "uncomfortable_number",
  "confession",
  "mirror_question",
  "unfair_ranking",
  "wrong_instruction",
  "serious_silly",
  "little_scene",
  "ready_made_result",
] as const;
export type HookArchetype = (typeof HOOK_ARCHETYPES)[number];

export const SF_GRADES = ["S", "F"] as const;
export type SfGrade = (typeof SF_GRADES)[number];

export const VISUAL_ASSET_TEMPLATES = [
  "quadrant",
  "unfair_ranking",
  "before_after",
  "price_breakdown",
  "table",
] as const;
export type VisualAssetTemplate = (typeof VISUAL_ASSET_TEMPLATES)[number];

export const COMMENT_MINE_CLUSTER_TYPES = [
  "you_forgot",
  "this_is_wrong",
  "best_story",
  "question",
] as const;
export type CommentMineClusterType = (typeof COMMENT_MINE_CLUSTER_TYPES)[number];

export const REPLY_SCAFFOLDS = ["number", "exception", "question", "joke", "story"] as const;
export type ReplyScaffold = (typeof REPLY_SCAFFOLDS)[number];

export const CRITIC_TRIAGE_BUCKETS = ["funny", "precise", "mute"] as const;
export type CriticTriageBucket = (typeof CRITIC_TRIAGE_BUCKETS)[number];

export const QUEST_PHASES = ["get_a_face", "make_noise", "find_the_shape", "ride_it"] as const;
export type QuestPhase = (typeof QUEST_PHASES)[number];

export const QUEST_DAY_STATUSES = ["pending", "in_progress", "completed", "skipped"] as const;
export type QuestDayStatus = (typeof QUEST_DAY_STATUSES)[number];

export const EXPERIMENT_STATUSES = [
  "active",
  "completed",
  "aborted",
] as const satisfies readonly ExperimentStatus[];

export const REPAIR_ROW_KEYS = [
  "under_200_views",
  "views_fine_no_follows",
  "saved_low_views",
  "likes_no_replies",
  "same_ten_people",
  "one_hit_then_nothing",
  "sudden_drop_near_zero",
  "hate_opening_app",
] as const satisfies readonly RepairRowKey[];

export const EXPERIMENT_REPAIR_KEYS = [...REPAIR_ROW_KEYS, "stall_diagnosis"] as const;
export type ExperimentRepairKey = (typeof EXPERIMENT_REPAIR_KEYS)[number];

export const HEALTH_AUDIT_STEPS = [
  "status",
  "reach",
  "engagement",
  "profile",
  "follows",
  "healthy",
] as const;
export type HealthAuditStep = (typeof HEALTH_AUDIT_STEPS)[number];

export const CREATOR_STUDIO_APPLICATION_STATUSES = [
  "not_applied",
  "pending",
  "approved",
  "rejected",
  "appealing",
] as const;
export type CreatorStudioApplicationStatus = (typeof CREATOR_STUDIO_APPLICATION_STATUSES)[number];

export const X_API_TRIGGERS = ["manual_ui", "cli", "mcp"] as const;
export type XApiTrigger = (typeof X_API_TRIGGERS)[number];

/**
 * Optional BYOK LLM configuration stored in SQLite.
 * Secret API keys are NEVER stored in this table — only provider metadata.
 */
export interface ByokLlmConfig {
  provider: string;
  model: string;
  baseUrl?: string;
}

/**
 * Creator's 2-hour daily availability window for human reply presence after posting.
 */
export interface AvailabilityWindow {
  label: string;
  startTime: string;
  durationMinutes: number;
  daysOfWeek?: number[];
}

export interface InterviewTurn {
  id: string;
  role: "interviewer" | "creator";
  rawText: string;
  sharpenedEnglish?: string;
  languageHint?: string;
  createdAt: string;
}

export interface FiveChecksState {
  strangerLegible: boolean;
  stopForLineOne: boolean;
  clearSendability: boolean;
  onlyIKnowDetail: boolean;
  stayAndAnswerTwoHours: boolean;
  score: number;
  passed: boolean;
  evaluatedAt: string;
}

export interface VisualAssetSpec {
  subtitle?: string;
  axisXLabel?: string;
  axisYLabel?: string;
  items: Array<Record<string, string | number | boolean | null>>;
  theme?: "midnight_enamel" | "porcelain_white";
}

export interface DailySprintSlots {
  readAndSaveDone: boolean;
  writeTwoPostsDone: boolean;
  quoteClimbingDone: boolean;
  answerAndFiveRepliesDone: boolean;
  dailyLogDone: boolean;
  tomorrowThreeLinesDone: boolean;
  minutesSpent?: number;
}

export interface ExperimentTopicTest {
  topicLabel: string;
  topicPillarId?: string;
  postIds: string[];
  medianViews?: number;
  outcome: "pending" | "working" | "stalled";
}

export interface ShadowbanAuditState {
  postLabelsClean: boolean;
  loginNoticesClean: boolean;
  searchLatestVisible: boolean;
  suggestionVisible: boolean;
  replyVisibilityOk: boolean;
  nonFollowerImpressionsHealthy: boolean;
  flaggedTriggers: string[];
  notes?: string;
}

export interface CreatorStudioPayoutEntry {
  paidAt: string;
  amountUsd: number;
  impressions?: number;
  notes?: string;
}

export interface CreatorStudioState {
  activePaidPlan: boolean;
  verifiedFollowersCount: number;
  verifiedHomeImpressions90d: number;
  ageAndCountryEligible: boolean;
  identityVerified: boolean;
  payoutAccountConnected: boolean;
  applicationStatus: CreatorStudioApplicationStatus;
  rejectedAt?: string;
  appealSubmittedAt?: string;
  retryEligibleDate?: string;
  payouts: CreatorStudioPayoutEntry[];
}
