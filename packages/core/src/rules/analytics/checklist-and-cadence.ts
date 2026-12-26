export interface NineteenStepChecklistItem {
  readonly step: number;
  readonly title: string;
  readonly category: "profile" | "writing" | "distribution" | "compounding";
}

export const NINETEEN_STEP_CHECKLIST: readonly NineteenStepChecklistItem[] = [
  { step: 1, title: "Get X Premium day one", category: "profile" },
  { step: 2, title: "Recognizable face PFP", category: "profile" },
  { step: 3, title: "Bio with reason to follow", category: "profile" },
  { step: 4, title: "Pin intro post", category: "profile" },
  { step: 5, title: "Pick 3 endless topics", category: "writing" },
  { step: 6, title: "Share real-life experiences", category: "writing" },
  { step: 7, title: "Write about failures too", category: "writing" },
  { step: 8, title: "Make reader main character", category: "writing" },
  { step: 9, title: "Spend more time on first sentence", category: "writing" },
  { step: 10, title: "Cut every unnecessary word", category: "writing" },
  { step: 11, title: "Turn complex ideas into simple visuals", category: "writing" },
  { step: 12, title: "Give bookmark-worthy value", category: "writing" },
  { step: 13, title: "Give something to disagree with", category: "distribution" },
  { step: 14, title: "Quote high-performing posts + insight", category: "distribution" },
  { step: 15, title: "Thoughtful replies under bigger accounts", category: "distribution" },
  { step: 16, title: "Turn 1 idea into 5 posts", category: "compounding" },
  { step: 17, title: "Experiment with formats daily", category: "compounding" },
  { step: 18, title: "Study analytics & double down", category: "compounding" },
  { step: 19, title: "Update pinned post as you grow", category: "compounding" },
] as const;

export interface NineteenStepProgress {
  readonly completedCount: number;
  readonly totalSteps: 19;
  readonly completionPercent: number;
  readonly nextItem: NineteenStepChecklistItem | undefined;
}

export function evaluateNineteenStepChecklist(
  completedSteps: readonly number[],
): NineteenStepProgress {
  const done = new Set<number>();
  for (const step of completedSteps) {
    if (Number.isInteger(step) && step >= 1 && step <= NINETEEN_STEP_CHECKLIST.length) {
      done.add(step);
    }
  }

  let nextItem: NineteenStepChecklistItem | undefined;
  for (const item of NINETEEN_STEP_CHECKLIST) {
    if (!done.has(item.step)) {
      nextItem = item;
      break;
    }
  }

  return {
    completedCount: done.size,
    totalSteps: 19,
    completionPercent: (done.size / NINETEEN_STEP_CHECKLIST.length) * 100,
    nextItem,
  };
}

export const OFFICIAL_X_RATE_CEILINGS = {
  unverified: {
    originalPostsPerDay: 50,
    repliesPerDay: 200,
  },
  verified: {
    totalUpdatesPerDay: 2_400,
    halfHourWindowsPerDay: 48,
    maxUpdatesPerHalfHourWindow: 50,
  },
  behavioralReplyGuardrail: {
    amberWarningAt: 65,
    hardCapPerDay: 80,
  },
} as const;

export interface RateCeilingCheckInput {
  readonly isVerified: boolean;
  readonly originalPostsToday: number;
  readonly repliesToday: number;
  readonly updatesLast30Minutes?: number;
}

export type BehavioralReplyStatus = "ok" | "amber_warning" | "cap_reached";

export interface RateCeilingCheckResult {
  readonly withinOfficialCeilings: boolean;
  readonly behavioralReplyStatus: BehavioralReplyStatus;
  readonly remainingOfficialPostsToday: number;
  readonly remainingOfficialRepliesToday: number;
  readonly remainingBehavioralRepliesToday: number;
  readonly halfHourWindowExceeded: boolean;
  readonly warnings: readonly string[];
}

interface OfficialCeilingPortion {
  readonly withinOfficialCeilings: boolean;
  readonly remainingOfficialPostsToday: number;
  readonly remainingOfficialRepliesToday: number;
  readonly halfHourWindowExceeded: boolean;
  readonly warnings: readonly string[];
}

function evaluateVerifiedCeiling(input: RateCeilingCheckInput): OfficialCeilingPortion {
  const warnings: string[] = [];
  const totalToday = input.originalPostsToday + input.repliesToday;
  const remaining = Math.max(0, OFFICIAL_X_RATE_CEILINGS.verified.totalUpdatesPerDay - totalToday);
  const halfHourWindowExceeded =
    input.updatesLast30Minutes !== undefined &&
    input.updatesLast30Minutes > OFFICIAL_X_RATE_CEILINGS.verified.maxUpdatesPerHalfHourWindow;
  if (totalToday > OFFICIAL_X_RATE_CEILINGS.verified.totalUpdatesPerDay) {
    warnings.push("Exceeded official verified ceiling of 2,400 updates/day.");
  }
  if (halfHourWindowExceeded) {
    warnings.push("Exceeded official half-hour burst ceiling (50 updates per 30-min window).");
  }
  return {
    withinOfficialCeilings:
      totalToday <= OFFICIAL_X_RATE_CEILINGS.verified.totalUpdatesPerDay && !halfHourWindowExceeded,
    remainingOfficialPostsToday: remaining,
    remainingOfficialRepliesToday: remaining,
    halfHourWindowExceeded,
    warnings,
  };
}

function evaluateUnverifiedCeiling(input: RateCeilingCheckInput): OfficialCeilingPortion {
  const warnings: string[] = [];
  if (input.originalPostsToday > OFFICIAL_X_RATE_CEILINGS.unverified.originalPostsPerDay) {
    warnings.push("Exceeded official unverified ceiling of 50 original posts/day.");
  }
  if (input.repliesToday > OFFICIAL_X_RATE_CEILINGS.unverified.repliesPerDay) {
    warnings.push("Exceeded official unverified ceiling of 200 replies/day.");
  }
  return {
    withinOfficialCeilings:
      input.originalPostsToday <= OFFICIAL_X_RATE_CEILINGS.unverified.originalPostsPerDay &&
      input.repliesToday <= OFFICIAL_X_RATE_CEILINGS.unverified.repliesPerDay,
    remainingOfficialPostsToday: Math.max(
      0,
      OFFICIAL_X_RATE_CEILINGS.unverified.originalPostsPerDay - input.originalPostsToday,
    ),
    remainingOfficialRepliesToday: Math.max(
      0,
      OFFICIAL_X_RATE_CEILINGS.unverified.repliesPerDay - input.repliesToday,
    ),
    halfHourWindowExceeded: false,
    warnings,
  };
}

function evaluateOfficialCeilingPortion(input: RateCeilingCheckInput): OfficialCeilingPortion {
  return input.isVerified ? evaluateVerifiedCeiling(input) : evaluateUnverifiedCeiling(input);
}

export function checkOfficialRateCeilings(input: RateCeilingCheckInput): RateCeilingCheckResult {
  const official = evaluateOfficialCeilingPortion(input);
  const warnings = [...official.warnings];

  let behavioralReplyStatus: BehavioralReplyStatus;
  if (input.repliesToday >= OFFICIAL_X_RATE_CEILINGS.behavioralReplyGuardrail.hardCapPerDay) {
    behavioralReplyStatus = "cap_reached";
    warnings.push(
      "Reached X-Guru anti-shadowban 80/day reply cap. Stop replying for today to avoid rate/visibility throttling.",
    );
  } else if (
    input.repliesToday >= OFFICIAL_X_RATE_CEILINGS.behavioralReplyGuardrail.amberWarningAt
  ) {
    behavioralReplyStatus = "amber_warning";
    warnings.push("Approaching 80/day anti-shadowban reply cap (65+ replies logged today).");
  } else {
    behavioralReplyStatus = "ok";
  }

  return {
    ...official,
    behavioralReplyStatus,
    remainingBehavioralRepliesToday: Math.max(
      0,
      OFFICIAL_X_RATE_CEILINGS.behavioralReplyGuardrail.hardCapPerDay - input.repliesToday,
    ),
    warnings,
  };
}

export const VOLUME_CADENCE_LADDER = [1, 3, 10, 25] as const;
export const CADENCE_STEP_HOLD_DAYS = 14;

export interface CadenceLadderInput {
  readonly currentDailyPosts: number;
  readonly daysAtCurrentStep: number;
  readonly currentStepMedianViews: number;
  readonly previousStepMedianViews?: number;
}

export type CadenceLadderDecision =
  | "hold_two_weeks"
  | "ready_to_step_up"
  | "maintain_and_diagnose"
  | "at_peak_cadence";

export interface CadenceLadderEvaluation {
  readonly currentRungPostsPerDay: number;
  readonly nextRungPostsPerDay: number | undefined;
  readonly decision: CadenceLadderDecision;
  readonly daysRemainingAtStep: number;
  readonly guidance: string;
}

function findCurrentCadenceIndex(currentDailyPosts: number): number {
  let currentIndex = 0;
  for (const [index, rung] of VOLUME_CADENCE_LADDER.entries()) {
    if (currentDailyPosts >= rung) {
      currentIndex = index;
    }
  }
  return currentIndex;
}

export function evaluateVolumeCadenceLadder(input: CadenceLadderInput): CadenceLadderEvaluation {
  const currentIndex = findCurrentCadenceIndex(input.currentDailyPosts);
  const currentRungPostsPerDay = VOLUME_CADENCE_LADDER[currentIndex] ?? 1;
  const nextRungPostsPerDay = VOLUME_CADENCE_LADDER[currentIndex + 1];
  const daysRemainingAtStep = Math.max(0, CADENCE_STEP_HOLD_DAYS - input.daysAtCurrentStep);

  if (nextRungPostsPerDay === undefined) {
    return {
      currentRungPostsPerDay,
      nextRungPostsPerDay: undefined,
      decision: "at_peak_cadence",
      daysRemainingAtStep: 0,
      guidance:
        "Operating at top cadence rung (25/day + V2 on >=5x breakouts). Polish after posting via V2 and series.",
    };
  }
  if (input.daysAtCurrentStep < CADENCE_STEP_HOLD_DAYS) {
    return {
      currentRungPostsPerDay,
      nextRungPostsPerDay,
      decision: "hold_two_weeks",
      daysRemainingAtStep,
      guidance: `Hold ${String(currentRungPostsPerDay)}/day for ${String(daysRemainingAtStep)} more day(s) (14-day minimum) and judge by median before stepping to ${String(nextRungPostsPerDay)}/day.`,
    };
  }

  const medianHeld =
    input.previousStepMedianViews === undefined ||
    input.previousStepMedianViews === 0 ||
    input.currentStepMedianViews >= input.previousStepMedianViews * 0.85;
  const decision: CadenceLadderDecision =
    medianHeld && input.currentStepMedianViews > 0 ? "ready_to_step_up" : "maintain_and_diagnose";

  return {
    currentRungPostsPerDay,
    nextRungPostsPerDay,
    decision,
    daysRemainingAtStep: 0,
    guidance:
      decision === "ready_to_step_up"
        ? `Median held across 2 weeks at ${String(currentRungPostsPerDay)}/day. Ready to step up to ${String(nextRungPostsPerDay)}/day.`
        : `Median dropped at ${String(currentRungPostsPerDay)}/day. Hold current rung and run a 1-variable repair experiment before increasing volume.`,
  };
}
