import type { AskAgentRequest } from "./ask-agent-context";

export function buildProfileAuditAgentPrompt(params: {
  readonly handle: string;
  readonly bio: string;
  readonly pinnedIntroId: string | null;
  readonly recentPostCount: number;
  readonly matchScore: string;
}): AskAgentRequest {
  return {
    skillId: "xguru-stranger-auditor",
    sessionTitle: "2-Second Profile Audit",
    context: { workspace: "vault", tab: "identity", extra: params },
    prompt: [
      `Run a Ch 4 2-Second Profile Match audit on @${params.handle}.`,
      "Inspect my live synced bio, pinned tweet, and recent 20 posts using xguru_profile_audit and xguru_x_sync_profile (when X API is configured), then workshop a sharper reader-benefit bio and stage a 4-line intro in Studio via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildDiscoverTopicsAgentPrompt(currentTopics: readonly string[]): AskAgentRequest {
  return {
    skillId: "xguru-life-interviewer",
    sessionTitle: "Discover My 3 Topics",
    context: { workspace: "vault", tab: "identity", extra: { currentTopics } },
    prompt: [
      "Analyze my synced X posts, Story Bank (xguru_stories), and Life Interviews (xguru_interview) to discover my exact 3 Ch 6 Topic Pillars (Money / Love / Can't Stop Arguing).",
      "Filter out generic opinion topics, propose 3 concrete pillars, and once I confirm them save them directly using xguru_topics_set.",
    ].join("\n"),
  };
}

export function buildMovingTrainsAgentPrompt(
  defaultTopic: string,
  dailyReplyCount: number,
): AskAgentRequest {
  return {
    skillId: "xguru-reply-radar",
    sessionTitle: "Find Moving Trains (<2h)",
    context: { workspace: "radar", tab: "trains", extra: { defaultTopic, dailyReplyCount } },
    prompt: [
      `Search for live <2h climbing Moving-Train posts across my 3 topics (focus: ${defaultTopic || "locked topic pillars"}) using xguru_x_search_moving_trains.`,
      "Rank the strongest <2h posts, run the Ch 14 6-point quote preflight (xguru_quote_coach), propose a sharp standalone quote angle, and provide a manual x.com/intent link (never auto-quote).",
    ].join("\n"),
  };
}

export function buildQuoteCoachAgentPrompt(params: {
  readonly sourceUrl: string;
  readonly sourceText: string;
  readonly sourceAgeMinutes: number | null;
  readonly topic: string;
  readonly quoteText: string;
}): AskAgentRequest {
  const lines = [
    "Coach my Ch 14 Moving-Train quote against all 6 preflight criteria using xguru_quote_coach.",
    params.sourceText.trim().length > 0 ? `Source post: "${params.sourceText.trim()}"` : "",
    params.quoteText.trim().length > 0 ? `Draft quote: "${params.quoteText.trim()}"` : "",
    "Give me 3 standalone angles that pick a clear side without sounding like AI slop, plus an x.com/intent link.",
  ].filter((line) => line.length > 0);
  return {
    skillId: "xguru-reply-radar",
    sessionTitle: "Quote Coach Preflight",
    context: { workspace: "radar", tab: "trains", draftText: params.quoteText, extra: params },
    prompt: lines.join("\n"),
  };
}

export function buildSyncTriageAgentPrompt(params: {
  readonly conversationId?: string;
  readonly dailyReplyCount?: number;
  readonly incomingCount?: number;
  readonly criticHandle?: string;
  readonly commentText?: string;
}): AskAgentRequest {
  const convHint =
    params.conversationId !== undefined && params.conversationId.trim().length > 0
      ? ` (conversationId: "${params.conversationId.trim()}")`
      : "";
  const commentHint =
    params.commentText !== undefined && params.commentText.trim().length > 0
      ? `Comment from @${params.criticHandle ?? "reader"}: "${params.commentText.trim()}"`
      : `Pull live replies using xguru_x_get_post_replies${convHint}, bucket critics into Funny / Precise->V2 / Mute (Ch 24), prioritize 4x mutual followers and unanswered responders (Ch 15), and coach short human 'Why?' reply drafts (strict HITL: zero auto-replies).`;
  return {
    skillId: "xguru-reply-radar",
    sessionTitle: "Sync & Triage Replies",
    context: { workspace: "radar", tab: "why", extra: params },
    prompt: commentHint,
  };
}

export function buildLabDiagnoseAgentPrompt(
  tab: "repair" | "health",
  sessionTitle: string,
  extra: Readonly<Record<string, unknown>>,
): AskAgentRequest {
  return {
    skillId: "xguru-stall-doctor",
    sessionTitle,
    context: { workspace: "lab", tab, extra },
    prompt: [
      "Run a full account diagnosis using xguru_diagnose_stall, xguru_repair_diagnose, and xguru_health_audit against Ch 13 & Ch 22.",
      "Pinpoint the single broken variable, highlight the matching repair row via xguru_ui_focus_item, and propose one 10-post single-variable experiment lock.",
    ].join("\n"),
  };
}

export function buildBatchRetroAgentPrompt(params: {
  readonly batchNumber: number;
  readonly startSequence: number;
  readonly endSequence: number;
  readonly postCount: number;
  readonly medianViews: number;
  readonly outliersCount: number;
}): AskAgentRequest {
  return {
    skillId: "xguru-batch-coach",
    sessionTitle: `Batch #${String(params.batchNumber)} Retro`,
    context: { workspace: "lab", tab: "batches", extra: params },
    prompt: [
      `Run a Ch 16 Prompt #4 (Reading Your Numbers) retrospective on Batch #${String(params.batchNumber)} (Posts #${String(params.startSequence)}–${String(params.endSequence)}, median ${String(params.medianViews)} views, ${String(params.outliersCount)} >=5x outliers).`,
      "Call xguru_batch_status to inspect my full cohort metrics, compare what my top posts share vs. my quietest posts, state what you are unsure about, and recommend the next single experiment.",
    ].join("\n"),
  };
}

export function buildQuestSpotlightAgentPrompt(params: {
  readonly day: number;
  readonly phaseLabel: string;
  readonly task: string;
  readonly workspace: string;
}): AskAgentRequest {
  return {
    sessionTitle: `Quest Day ${String(params.day)} Coach`,
    context: { workspace: "today", extra: params },
    prompt: `Coach me through Day ${String(params.day)} of the 30-Day Zero-to-Traction Quest (${params.phaseLabel}): "${params.task}". Check my current progress with xguru_today and help me execute today's concrete step.`,
  };
}

export function buildAuditionHudAgentPrompt(params: {
  readonly postId?: string;
  readonly bodyPreview?: string;
  readonly views: number;
  readonly activeAuditionCount: number;
}): AskAgentRequest {
  const isIdle = params.bodyPreview === undefined;
  return {
    skillId: isIdle ? "xguru-hook-lab" : "xguru-reply-radar",
    sessionTitle: isIdle ? "Plan Next Original Post" : "2-Hour Audition Coach",
    context: {
      workspace: "today",
      postId: params.postId,
      draftText: params.bodyPreview,
      extra: params,
    },
    prompt: isIdle
      ? "Help me plan my next original post to clear the 2-hour / 200-view Home Feed audition door using my Story Bank and 3 locked topics."
      : `My original post ("${params.bodyPreview}") is in its 2-hour Audition window (${String(params.views)} / 200 views). Help me triage early replies with sharp 'Why?' questions and spot any V2 breakout signals (zero auto-replies).`,
  };
}

export function buildCalibrationAuditAgentPrompt(params: {
  readonly total: number;
  readonly strangerCount: number;
  readonly friendCount: number;
  readonly samplePosts: readonly string[];
}): AskAgentRequest {
  return {
    skillId: "xguru-stranger-auditor",
    sessionTitle: "Day-Zero S/F Stranger Audit",
    context: { workspace: "calibration", tab: "2", extra: params },
    prompt: [
      `Review my Day-Zero Ch 1 Stranger vs. Friend (S/F) audit (${String(params.strangerCount)} S / ${String(params.friendCount)} F across ${String(params.total)} posts).`,
      "Call xguru_audit_sf, show me the sharpest patterns making my posts insider-only, and rewrite my weakest Line 1 as an example.",
    ].join("\n"),
  };
}

export function buildTopBookmarksFollowupPrompt(params: {
  readonly workspace: "today" | "lab";
  readonly windowLabel: string;
  readonly items: readonly {
    readonly id: string;
    readonly preview: string;
    readonly bookmarks: number;
    readonly views: number;
  }[];
}): AskAgentRequest {
  const summaryLines =
    params.items.length === 0
      ? ["(No synced bookmarked posts yet — inspect my recent posts with xguru_batch_status.)"]
      : params.items.map(
          (item, index) =>
            `${String(index + 1)}. "${item.preview}" (${String(item.bookmarks)} bookmarks, ${String(item.views)} views)`,
        );
  return {
    skillId: "xguru-argument-angle",
    sessionTitle: "Top 3 Bookmarks Follow-Ups",
    context: { workspace: params.workspace, extra: params },
    prompt: [
      `Build concrete follow-up post angles from my Top 3 Bookmarked Posts (${params.windowLabel}):`,
      ...summaryLines,
      "Explain why strangers saved these posts, propose 3 follow-up post briefs (1-to-5 multiplier / deeper breakdown / sharper checklist), and stage the strongest brief into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildResurrectionHookPrompt(params: {
  readonly postId: string;
  readonly body: string;
  readonly views: number;
  readonly attemptNumber: number;
}): AskAgentRequest {
  return {
    skillId: "xguru-hook-lab",
    sessionTitle: `Fresh First Line · Attempt ${String(params.attemptNumber)}/3`,
    context: {
      workspace: "lab",
      tab: "repair",
      postId: params.postId,
      draftText: params.body,
      extra: params,
    },
    prompt: [
      `This gate-passed post stalled at ${String(params.views)} views and is ready for Attempt ${String(params.attemptNumber)}/3 (3-Tries Rule — rewritten posts start fresh after 48h TTL / 7-day cooldown):`,
      `"${params.body}"`,
      "Attack the old Line 1, pitch 3 sharper cold-reader first lines (concrete number, confession, or mirror question) without AI slop, and stage the strongest rewritten draft into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}
