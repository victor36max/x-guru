import type { HookArchetypeId, PostKind, PostShape, SfGrade } from "../types.js";

export interface FiveChecksInput {
  strangerLegible: boolean;
  stopForLineOne: boolean;
  clearSendability: boolean;
  onlyIKnowDetail: boolean;
  stayAndAnswerTwoHours: boolean;
  evaluatedAt?: string;
  /** Ignored: score is always derived from the 5 boolean checks. */
  score?: number;
  /** Ignored: passed is always derived as `readAloudConfirmed && score >= 4`. */
  passed?: boolean;
}

export interface CreateScratchPostInput {
  kind?: PostKind;
  shape?: PostShape | null;
  topicPillarId?: string | null;
  storyId?: string | null;
  hookArchetype?: HookArchetypeId | null;
  starterId?: string | null;
  parentPostId?: string | null;
  seriesName?: string | null;
  seriesPart?: number | null;
  rawDraft?: string;
  body?: string;
  seededFirstComment?: string | null;
  splitLinkReply?: string | null;
  deliberateOmission?: string | null;
  sendabilityWho?: string | null;
  sendabilityWhy?: string | null;
  numericQaVerified?: boolean;
  quotedXPostId?: string | null;
  createdAt?: string;
}

export interface UpdatePostInput {
  kind?: PostKind;
  shape?: PostShape | null;
  topicPillarId?: string | null;
  storyId?: string | null;
  hookArchetype?: HookArchetypeId | null;
  starterId?: string | null;
  seriesName?: string | null;
  seriesPart?: number | null;
  v2BridgeReplyId?: string | null;
  rawDraft?: string;
  body?: string;
  seededFirstComment?: string | null;
  splitLinkReply?: string | null;
  deliberateOmission?: string | null;
  sendabilityWho?: string | null;
  sendabilityWhy?: string | null;
  sfGrade?: SfGrade | null;
  numericQaVerified?: boolean;
  quotedXPostId?: string | null;
  isResurrectionCandidate?: boolean;
  retryCount?: number;
  nextRetryAt?: string | null;
  status?: "scratch_24h" | "archived";
}

export interface RecordResurrectionRetryOptions {
  mode?: "verbatim" | "new_hook";
  customFirstLine?: string;
  nowIso?: string;
}

export interface PublishPostOptions {
  publishedAt?: string;
  xPostId?: string | null;
  v2BridgeReplyId?: string | null;
}

export interface UpdatePostMetricsInput {
  views?: number;
  followerImpressions?: number;
  nonFollowerImpressions?: number;
  qualifiedImpressions?: number;
  profileVisits?: number;
  copyLinks?: number;
  likes?: number;
  replies?: number;
  reposts?: number;
  quotes?: number;
  bookmarks?: number;
  followsAttributed?: number;
  isResurrectionCandidate?: boolean;
}
