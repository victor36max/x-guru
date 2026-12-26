export type ShadowbanAuditStepId =
  | "post_labels"
  | "login_notices"
  | "search_test"
  | "suggestion_test"
  | "reply_visibility_test"
  | "analytics_split";

export interface ShadowbanAuditStepDefinition {
  readonly step: 1 | 2 | 3 | 4 | 5 | 6;
  readonly id: ShadowbanAuditStepId;
  readonly title: string;
  readonly instruction: string;
}

export const SHADOWBAN_AUDIT_STEPS: readonly ShadowbanAuditStepDefinition[] = [
  {
    step: 1,
    id: "post_labels",
    title: "Check post labels",
    instruction: "Inspect recent posts while logged in for policy labels (appealable if wrong).",
  },
  {
    step: 2,
    id: "login_notices",
    title: "Check login notices",
    instruction:
      "Check both mobile app and desktop browser for limited-state countdowns or verification prompts.",
  },
  {
    step: 3,
    id: "search_test",
    title: "Search test (non-follower account)",
    instruction:
      "Search a distinctive phrase from a post <1h old in Latest tab and your handle in People tab (Safe Search off if media marked sensitive).",
  },
  {
    step: 4,
    id: "suggestion_test",
    title: "Suggestion test",
    instruction: "Type your name slowly into the search box from a non-follower account.",
  },
  {
    step: 5,
    id: "reply_visibility_test",
    title: "Reply visibility test",
    instruction: "Reply on 2-3 busy threads and check placement from a non-follower account.",
  },
  {
    step: 6,
    id: "analytics_split",
    title: "Analytics non-follower split",
    instruction:
      "Compare non-follower vs. follower impressions; a sharp non-follower drop while follower views hold signals a visibility limit.",
  },
] as const;

export type ShadowbanTriggerId =
  | "duplicate_posts_or_links"
  | "bulk_unsolicited_replies_mentions_dms"
  | "follow_churn"
  | "aggressive_likes_reposts_quotes"
  | "buying_or_trading_engagement"
  | "cross_posting_identical_text"
  | "policy_violating_content";

export interface ShadowbanTriggerDefinition {
  readonly id: ShadowbanTriggerId;
  readonly label: string;
  readonly detail: string;
}

export const SHADOWBAN_TRIGGERS: readonly ShadowbanTriggerDefinition[] = [
  {
    id: "duplicate_posts_or_links",
    label: "Duplicate or near-duplicate posts/links",
    detail: "Avoid delete-and-repost identical text or repeating identical links.",
  },
  {
    id: "bulk_unsolicited_replies_mentions_dms",
    label: "Bulk unsolicited replies, mentions, or DMs",
    detail: "Keep replies human-paced and below 80/day.",
  },
  {
    id: "follow_churn",
    label: "Follow churn / aggressive follow-unfollow",
    detail: "Do not mass follow and unfollow accounts.",
  },
  {
    id: "aggressive_likes_reposts_quotes",
    label: "Aggressive likes, reposts, or quotes",
    detail: "Avoid rapid bursts of automated-looking engagement.",
  },
  {
    id: "buying_or_trading_engagement",
    label: "Buying or trading engagement",
    detail: "Zero engagement pods, paid boosts, or follow-for-follow.",
  },
  {
    id: "cross_posting_identical_text",
    label: "Cross-posting identical text across multiple accounts",
    detail:
      "Up to 10 distinct non-duplicative accounts permitted; localization into another language is allowed.",
  },
  {
    id: "policy_violating_content",
    label: "Policy-violating content",
    detail: "Remove genuinely violating posts or edit flagged profile/media.",
  },
] as const;

export const SHADOWBAN_POST_ENFORCEMENT_MEASURES = [
  "Excluded from search results, trends, and recommended notifications.",
  "Removed from For You and Following timelines (directly kills monetization).",
  "Discoverability restricted to author's profile or direct link only.",
  "Downranked in replies.",
  "Engagement actions restricted (likes, replies, reposts, quotes, bookmarks, share, pin, edit disabled).",
] as const;

export const SHADOWBAN_ACCOUNT_ENFORCEMENT_MEASURES = [
  "Temporary limited state (login notice; followers-only activity; filtered from search/notifications).",
  "Filtered from search for duplicate or automated posting.",
  "Read-only mode.",
  "Lock pending phone/email verification (removed from counts until verified).",
] as const;

export interface ShadowbanAuditInput {
  readonly postLabelsFound: boolean;
  readonly loginNoticeFound: boolean;
  readonly verificationOfferedAtLogin?: boolean;
  readonly visibleInNonFollowerSearch: boolean;
  readonly visibleInSearchSuggestions: boolean;
  readonly repliesVisibleNormally: boolean;
  readonly baselineNonFollowerImpressions: number;
  readonly currentNonFollowerImpressions: number;
  readonly baselineFollowerImpressions: number;
  readonly currentFollowerImpressions: number;
  readonly activeTriggers: readonly ShadowbanTriggerId[];
}

export type ShadowbanAuditStatus = "clear" | "suspected" | "confirmed_limit";

export interface ShadowbanAuditReport {
  readonly status: ShadowbanAuditStatus;
  readonly failedSteps: readonly ShadowbanAuditStepId[];
  readonly activeTriggers: readonly ShadowbanTriggerDefinition[];
  readonly nonFollowerDropDetected: boolean;
  readonly criticalVerificationWarning: string | undefined;
  readonly recoveryChecklist: readonly string[];
}

function collectFailedShadowbanSteps(
  input: ShadowbanAuditInput,
  nonFollowerDropDetected: boolean,
): readonly ShadowbanAuditStepId[] {
  const failedSteps: ShadowbanAuditStepId[] = [];
  if (input.postLabelsFound) {
    failedSteps.push("post_labels");
  }
  if (input.loginNoticeFound) {
    failedSteps.push("login_notices");
  }
  if (!input.visibleInNonFollowerSearch) {
    failedSteps.push("search_test");
  }
  if (!input.visibleInSearchSuggestions) {
    failedSteps.push("suggestion_test");
  }
  if (!input.repliesVisibleNormally) {
    failedSteps.push("reply_visibility_test");
  }
  if (nonFollowerDropDetected) {
    failedSteps.push("analytics_split");
  }
  return failedSteps;
}

function buildRecoveryChecklist(
  status: ShadowbanAuditStatus,
  postLabelsFound: boolean,
  criticalVerificationWarning: string | undefined,
): readonly string[] {
  if (status === "clear") {
    return [];
  }
  const checklist: string[] = [
    "Stop all offending or high-velocity behavior immediately.",
    "Revoke any third-party auto-posting apps.",
  ];
  if (criticalVerificationWarning !== undefined) {
    checklist.push(criticalVerificationWarning);
  }
  if (postLabelsFound) {
    checklist.push("Appeal wrongful labels or delete genuinely violating posts.");
  }
  checklist.push(
    "Edit flagged profile/media if applicable, then return to steady original posting (never delete-and-repost identical text or beg for likes/RTs).",
  );
  return checklist;
}

export function evaluateShadowbanAudit(input: ShadowbanAuditInput): ShadowbanAuditReport {
  const nonFollowerRatio =
    input.baselineNonFollowerImpressions > 0
      ? input.currentNonFollowerImpressions / input.baselineNonFollowerImpressions
      : 1;
  const followerRatio =
    input.baselineFollowerImpressions > 0
      ? input.currentFollowerImpressions / input.baselineFollowerImpressions
      : 1;
  const nonFollowerDropDetected =
    input.baselineNonFollowerImpressions > 0 && nonFollowerRatio <= 0.5 && followerRatio >= 0.7;

  const failedSteps = collectFailedShadowbanSteps(input, nonFollowerDropDetected);
  const triggerSet = new Set(input.activeTriggers);
  const activeTriggers = SHADOWBAN_TRIGGERS.filter((trigger) => triggerSet.has(trigger.id));

  let status: ShadowbanAuditStatus;
  if (input.postLabelsFound || input.loginNoticeFound || failedSteps.length >= 2) {
    status = "confirmed_limit";
  } else if (failedSteps.length === 1 || activeTriggers.length > 0) {
    status = "suspected";
  } else {
    status = "clear";
  }

  const criticalVerificationWarning =
    input.verificationOfferedAtLogin === true
      ? 'CRITICAL: Verify phone/email immediately — NEVER click "wait out limited state" because it permanently forfeits verification restore for that episode.'
      : undefined;

  return {
    status,
    failedSteps,
    activeTriggers,
    nonFollowerDropDetected,
    criticalVerificationWarning,
    recoveryChecklist: buildRecoveryChecklist(
      status,
      input.postLabelsFound,
      criticalVerificationWarning,
    ),
  };
}
