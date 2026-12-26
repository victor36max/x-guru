import { DAY_MS, HOUR_MS } from "./resurrection.js";

export const V2_BREAKOUT_MULTIPLIER = 5;
export const V2_SAME_DAY_WINDOW_HOURS = 24;
export const V2_WARM_TTL_HOURS = 48;

export const V2_EXECUTION_STEPS = [
  "Answer the first comments to keep the conversation alive.",
  'Write down every "you forgot" and every "this is wrong because."',
  "Make the better version the same day (more items, sharper first line, or missing half).",
  'Announce V2 explicitly: "Read every comment. Added everything you said was missing."',
  "Put a reply link to V2 underneath the original V1 post.",
] as const;

export const NEXT_DAY_SELF_QUOTE_WINDOW_HOURS = { min: 18, max: 24 } as const;
export const DELAYED_SELF_QUOTE_WINDOW_DAYS = { min: 4, max: 7 } as const;

export interface V2BreakoutPostInput {
  readonly id: string;
  readonly views: number;
  readonly publishedAtMs: number;
  readonly v2Published?: boolean;
}

export type V2BreakoutUrgency =
  | "immediate_same_day"
  | "warm_within_48h"
  | "expired_past_48h"
  | "already_shipped"
  | "not_triggered";

export interface V2BreakoutEvaluation {
  readonly postId: string;
  readonly triggered: boolean;
  readonly multiplier: number;
  readonly rollingMedianViews: number;
  readonly elapsedHours: number;
  readonly urgency: V2BreakoutUrgency;
  readonly sameDayDeadlineMs: number;
  readonly steps: readonly string[];
}

export interface SelfQuotePostInput {
  readonly id: string;
  readonly views: number;
  readonly publishedAtMs: number;
  readonly nextDaySelfQuoted?: boolean;
  readonly delayedSelfQuoted?: boolean;
}

export type SelfQuoteTriggerState = "not_eligible" | "upcoming" | "due" | "missed" | "completed";

export interface SelfQuoteWindowEvaluation {
  readonly due: boolean;
  readonly state: SelfQuoteTriggerState;
  readonly windowStartMs: number;
  readonly windowEndMs: number;
  readonly prompt: string;
}

export interface SelfQuoteTriggersResult {
  readonly postId: string;
  readonly multiplier: number;
  readonly elapsedHours: number;
  readonly nextDayTrigger: SelfQuoteWindowEvaluation;
  readonly delayedTrigger: SelfQuoteWindowEvaluation;
}

export function evaluateV2Breakout(
  post: V2BreakoutPostInput,
  rollingMedianViews: number,
  nowMs: number,
): V2BreakoutEvaluation {
  const multiplier = rollingMedianViews > 0 ? post.views / rollingMedianViews : 0;
  const triggered = rollingMedianViews > 0 && multiplier >= V2_BREAKOUT_MULTIPLIER;
  const elapsedHours = (nowMs - post.publishedAtMs) / HOUR_MS;
  const sameDayDeadlineMs = post.publishedAtMs + V2_SAME_DAY_WINDOW_HOURS * HOUR_MS;

  let urgency: V2BreakoutUrgency;
  if (!triggered) {
    urgency = "not_triggered";
  } else if (post.v2Published === true) {
    urgency = "already_shipped";
  } else if (elapsedHours >= 0 && elapsedHours <= V2_SAME_DAY_WINDOW_HOURS) {
    urgency = "immediate_same_day";
  } else if (elapsedHours > V2_SAME_DAY_WINDOW_HOURS && elapsedHours < V2_WARM_TTL_HOURS) {
    urgency = "warm_within_48h";
  } else {
    urgency = "expired_past_48h";
  }

  return {
    postId: post.id,
    triggered,
    multiplier,
    rollingMedianViews,
    elapsedHours,
    urgency,
    sameDayDeadlineMs,
    steps: triggered ? V2_EXECUTION_STEPS : [],
  };
}

function buildSelfQuoteWindow(params: {
  readonly nowMs: number;
  readonly windowStartMs: number;
  readonly windowEndMs: number;
  readonly eligible: boolean;
  readonly completed: boolean;
  readonly prompt: string;
}): SelfQuoteWindowEvaluation {
  let state: SelfQuoteTriggerState;
  if (params.completed) {
    state = "completed";
  } else if (!params.eligible) {
    state = "not_eligible";
  } else if (params.nowMs < params.windowStartMs) {
    state = "upcoming";
  } else if (params.nowMs <= params.windowEndMs) {
    state = "due";
  } else {
    state = "missed";
  }

  return {
    due: state === "due",
    state,
    windowStartMs: params.windowStartMs,
    windowEndMs: params.windowEndMs,
    prompt: params.prompt,
  };
}

export function evaluateSelfQuoteTriggers(
  post: SelfQuotePostInput,
  rollingMedianViews: number,
  nowMs: number,
  options: {
    readonly nextDayMinMultiplier?: number;
    readonly delayedMinMultiplier?: number;
  } = {},
): SelfQuoteTriggersResult {
  const nextDayMinMultiplier = options.nextDayMinMultiplier ?? V2_BREAKOUT_MULTIPLIER;
  const delayedMinMultiplier = options.delayedMinMultiplier ?? 3;
  const multiplier = rollingMedianViews > 0 ? post.views / rollingMedianViews : 0;

  return {
    postId: post.id,
    multiplier,
    elapsedHours: (nowMs - post.publishedAtMs) / HOUR_MS,
    nextDayTrigger: buildSelfQuoteWindow({
      nowMs,
      windowStartMs: post.publishedAtMs + NEXT_DAY_SELF_QUOTE_WINDOW_HOURS.min * HOUR_MS,
      windowEndMs: post.publishedAtMs + NEXT_DAY_SELF_QUOTE_WINDOW_HOURS.max * HOUR_MS,
      eligible: rollingMedianViews > 0 && multiplier >= nextDayMinMultiplier,
      completed: post.nextDaySelfQuoted === true,
      prompt: 'Quote your breakout post 18-24h later with "the thing you left out."',
    }),
    delayedTrigger: buildSelfQuoteWindow({
      nowMs,
      windowStartMs: post.publishedAtMs + DELAYED_SELF_QUOTE_WINDOW_DAYS.min * DAY_MS,
      windowEndMs: post.publishedAtMs + DELAYED_SELF_QUOTE_WINDOW_DAYS.max * DAY_MS,
      eligible: rollingMedianViews > 0 && multiplier >= delayedMinMultiplier,
      completed: post.delayedSelfQuoted === true,
      prompt:
        "Post is past its 48h TTL (Day +4 to +7). Self-quote it with a sharper angle, tighter list, or best-comment answer.",
    }),
  };
}
