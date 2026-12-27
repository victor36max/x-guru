import { ENGAGEMENT_POD_RECOMMENDATION, ENGAGEMENT_POD_RULE } from "./stall-diagnosis.js";

export type RepairRowKey =
  | "under_200_views"
  | "views_fine_no_follows"
  | "saved_low_views"
  | "likes_no_replies"
  | "same_ten_people"
  | "one_hit_then_nothing"
  | "sudden_drop_near_zero"
  | "hate_opening_app";

export interface RepairTableRow {
  readonly key: RepairRowKey;
  readonly symptom: string;
  readonly probableCause: string;
  readonly whatToChange: string;
}

export const REPAIR_TABLE_ROWS: readonly RepairTableRow[] = [
  {
    key: "under_200_views",
    symptom: "Under 200 views on everything",
    probableCause: "Nobody is in the room yet",
    whatToChange: "Less polishing, more replies and quotes for two weeks",
  },
  {
    key: "views_fine_no_follows",
    symptom: "Views are fine, nobody follows",
    probableCause: "They liked the post and couldn't tell who you are",
    whatToChange: "The four lines and the next post in the same shape",
  },
  {
    key: "saved_low_views",
    symptom: "People save it and don't look at it",
    probableCause: "Useful post, sleepy first line",
    whatToChange: "Same post, new hook, post it again",
  },
  {
    key: "likes_no_replies",
    symptom: "Lots of likes, no replies",
    probableCause: "You said everything",
    whatToChange: "Leave something out. Ask an easy question",
  },
  {
    key: "same_ten_people",
    symptom: "Same ten people every time",
    probableCause: "You write for friends",
    whatToChange: "Back to chapter 1. Mark your posts S and F",
  },
  {
    key: "one_hit_then_nothing",
    symptom: "One hit, then nothing",
    probableCause: "You had an evening, not a format",
    whatToChange: "Second version, then three new topics in that shape",
  },
  {
    key: "sudden_drop_near_zero",
    symptom: "Sudden drop to almost zero",
    probableCause: "Too many fast replies, or a limit on the account",
    whatToChange: "Slow down for a few days and check your account status",
  },
  {
    key: "hate_opening_app",
    symptom: "You hate opening the app",
    probableCause: "You're posting what you think you should",
    whatToChange: "Change one topic to something you love arguing about",
  },
] as const;

export interface RepairDiagnosticSignals {
  readonly medianViews: number;
  readonly previousMedianViews?: number;
  readonly followRate?: number;
  readonly bookmarkToViewRate?: number;
  readonly likesCount?: number;
  readonly repliesCount?: number;
  readonly uniqueRepliersLast10Posts?: number;
  readonly hasSingleHitWithoutRepeatFormat?: boolean;
  readonly hatesOpeningApp?: boolean;
  readonly rapidDirectLinkLikesFlatline?: boolean;
}

export interface EngagementPodDiagnosis {
  readonly detected: boolean;
  readonly rule: string;
  readonly recommendation: string;
}

export interface RepairDiagnosisResult {
  readonly primaryMatch: RepairTableRow | undefined;
  readonly matchedRows: readonly RepairTableRow[];
  readonly oneVariableRule: string;
  readonly engagementPodDiagnosis: EngagementPodDiagnosis | null;
}

export function getRepairRow(key: RepairRowKey): RepairTableRow {
  const row = REPAIR_TABLE_ROWS.find((item) => item.key === key);
  if (row === undefined) {
    throw new RangeError(`Unknown repair row key: ${key}`);
  }
  return row;
}

interface RepairMatcherRule {
  readonly key: RepairRowKey;
  readonly matches: (signals: RepairDiagnosticSignals) => boolean;
}

const REPAIR_MATCHER_RULES: readonly RepairMatcherRule[] = [
  {
    key: "sudden_drop_near_zero",
    matches: (signals) =>
      signals.previousMedianViews !== undefined &&
      signals.previousMedianViews >= 200 &&
      signals.medianViews <= signals.previousMedianViews * 0.15,
  },
  {
    key: "under_200_views",
    matches: (signals) => signals.medianViews < 200,
  },
  {
    key: "views_fine_no_follows",
    matches: (signals) =>
      signals.medianViews >= 1_000 &&
      signals.followRate !== undefined &&
      signals.followRate < 0.0005,
  },
  {
    key: "saved_low_views",
    matches: (signals) =>
      signals.medianViews < 2_000 &&
      signals.bookmarkToViewRate !== undefined &&
      signals.bookmarkToViewRate >= 0.02,
  },
  {
    key: "likes_no_replies",
    matches: (signals) =>
      signals.likesCount !== undefined &&
      signals.repliesCount !== undefined &&
      signals.likesCount >= 20 &&
      signals.repliesCount / signals.likesCount < 0.05,
  },
  {
    key: "same_ten_people",
    matches: (signals) =>
      signals.uniqueRepliersLast10Posts !== undefined &&
      signals.uniqueRepliersLast10Posts > 0 &&
      signals.uniqueRepliersLast10Posts <= 10,
  },
  {
    key: "one_hit_then_nothing",
    matches: (signals) => signals.hasSingleHitWithoutRepeatFormat === true,
  },
  {
    key: "hate_opening_app",
    matches: (signals) => signals.hatesOpeningApp === true,
  },
];

export function diagnoseRepairRows(signals: RepairDiagnosticSignals): RepairDiagnosisResult {
  const matchedRows: RepairTableRow[] = [];
  for (const rule of REPAIR_MATCHER_RULES) {
    if (rule.matches(signals)) {
      matchedRows.push(getRepairRow(rule.key));
    }
  }

  const engagementPodDiagnosis: EngagementPodDiagnosis | null =
    signals.rapidDirectLinkLikesFlatline === true
      ? {
          detected: true,
          rule: ENGAGEMENT_POD_RULE,
          recommendation: ENGAGEMENT_POD_RECOMMENDATION,
        }
      : null;

  return {
    primaryMatch: matchedRows[0],
    matchedRows,
    oneVariableRule:
      "Do not fix everything at once. Pick one repair row, change that single variable, and give it 10 posts.",
    engagementPodDiagnosis,
  };
}
