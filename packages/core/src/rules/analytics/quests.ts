import { THIRTY_DAY_QUESTS, type QuestDayDefinition, type QuestPhaseId } from "./quests-catalog.js";

export { THIRTY_DAY_QUESTS } from "./quests-catalog.js";
export type { QuestDayDefinition, QuestPhaseId, QuestWorkspace } from "./quests-catalog.js";

export interface QuestProgressSummary {
  readonly completedCount: number;
  readonly totalDays: 30;
  readonly completionPercent: number;
  readonly isComplete: boolean;
  readonly nextDay: QuestDayDefinition | undefined;
  readonly currentPhase: QuestPhaseId;
}

export function getQuestDay(day: number): QuestDayDefinition | undefined {
  if (!Number.isInteger(day) || day < 1 || day > THIRTY_DAY_QUESTS.length) {
    return undefined;
  }
  return THIRTY_DAY_QUESTS[day - 1];
}

export function evaluateQuestProgress(completedDays: readonly number[]): QuestProgressSummary {
  const uniqueValid = new Set<number>();
  for (const day of completedDays) {
    if (Number.isInteger(day) && day >= 1 && day <= THIRTY_DAY_QUESTS.length) {
      uniqueValid.add(day);
    }
  }

  let nextDay: QuestDayDefinition | undefined;
  for (const quest of THIRTY_DAY_QUESTS) {
    if (!uniqueValid.has(quest.day)) {
      nextDay = quest;
      break;
    }
  }

  const completedCount = uniqueValid.size;
  return {
    completedCount,
    totalDays: 30,
    completionPercent: (completedCount / THIRTY_DAY_QUESTS.length) * 100,
    isComplete: completedCount === THIRTY_DAY_QUESTS.length,
    nextDay,
    currentPhase: nextDay === undefined ? "ride_it" : nextDay.phase,
  };
}

export const MONTH_2_MIN_SERIES_FOCUS_RATIO = 0.7;
export const MONTH_3_MIN_WINNER_FOCUS_RATIO = 0.8;

export type GrowthHorizonPhase =
  | "month_1_quest"
  | "month_2_series_building"
  | "month_3_scale_winner"
  | "post_90_day_compound";

export interface MonthFocusGuardInput {
  readonly accountAgeDays: number;
  readonly totalPostsInWindow: number;
  readonly seriesPostsInWindow: number;
  readonly winningShapePostsInWindow: number;
  readonly offFormatSideProjectsStarted?: number;
}

export interface MonthFocusGuardResult {
  readonly phase: GrowthHorizonPhase;
  readonly focusRatio: number;
  readonly targetFocusRatio: number;
  readonly onTrack: boolean;
  readonly distractionAlert: boolean;
  readonly guidance: string;
}

function evaluateMonthTwo(
  input: MonthFocusGuardInput,
  sideProjects: number,
): MonthFocusGuardResult {
  const focusRatio =
    input.totalPostsInWindow > 0 ? input.seriesPostsInWindow / input.totalPostsInWindow : 0;
  const onTrack =
    input.totalPostsInWindow > 0 &&
    focusRatio >= MONTH_2_MIN_SERIES_FOCUS_RATIO &&
    sideProjects === 0;
  return {
    phase: "month_2_series_building",
    focusRatio,
    targetFocusRatio: MONTH_2_MIN_SERIES_FOCUS_RATIO,
    onTrack,
    distractionAlert: !onTrack,
    guidance: onTrack
      ? "Month 2 on track: keep building your numbered series around the winning shape."
      : "Month 2 focus drift: dedicate at least 70% of posts to building a series around your winning shape before adding side formats.",
  };
}

function evaluateMonthThree(
  input: MonthFocusGuardInput,
  sideProjects: number,
): MonthFocusGuardResult {
  const focusRatio =
    input.totalPostsInWindow > 0 ? input.winningShapePostsInWindow / input.totalPostsInWindow : 0;
  const distractionAlert =
    sideProjects > 0 ||
    input.totalPostsInWindow === 0 ||
    focusRatio < MONTH_3_MIN_WINNER_FOCUS_RATIO;
  return {
    phase: "month_3_scale_winner",
    focusRatio,
    targetFocusRatio: MONTH_3_MIN_WINNER_FOCUS_RATIO,
    onTrack: !distractionAlert,
    distractionAlert,
    guidance: distractionAlert
      ? "Month 3 Anti-Distraction Guard (Don't Start a Podcast): keep >=80% of output on making more of whatever already won. Nothing else."
      : "Month 3 locked in: keep compounding what won with zero side-project drift.",
  };
}

export function evaluateMonthFocusGuard(input: MonthFocusGuardInput): MonthFocusGuardResult {
  const sideProjects = input.offFormatSideProjectsStarted ?? 0;

  if (input.accountAgeDays <= 30) {
    return {
      phase: "month_1_quest",
      focusRatio: 1,
      targetFocusRatio: 0,
      onTrack: true,
      distractionAlert: false,
      guidance:
        "Month 1 (Days 1-30): execute the 30-day roadmap to discover your repeatable winning shape.",
    };
  }
  if (input.accountAgeDays <= 60) {
    return evaluateMonthTwo(input, sideProjects);
  }
  if (input.accountAgeDays <= 90) {
    return evaluateMonthThree(input, sideProjects);
  }

  const focusRatio =
    input.totalPostsInWindow > 0 ? input.winningShapePostsInWindow / input.totalPostsInWindow : 0;
  const onTrack = focusRatio >= MONTH_2_MIN_SERIES_FOCUS_RATIO;
  return {
    phase: "post_90_day_compound",
    focusRatio,
    targetFocusRatio: MONTH_2_MIN_SERIES_FOCUS_RATIO,
    onTrack,
    distractionAlert: !onTrack,
    guidance: onTrack
      ? "90-day runway completed: continue compounding your core shape and durable assets."
      : "Core shape share dropped below 70%: protect your winning format before expanding.",
  };
}
