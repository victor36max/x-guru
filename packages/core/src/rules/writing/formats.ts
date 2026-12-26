import { normalizeWhitespace } from "./shared.js";

export type ContentShapeId =
  | "list"
  | "two_answer_question"
  | "before_and_after"
  | "photo_one_line"
  | "ranking"
  | "tiny_story_dialogue"
  | "table"
  | "wrong_instruction"
  | "price_breakdown"
  | "letter_to_someone"
  | "quadrant_chart";

export const CONTENT_SHAPES: readonly {
  readonly id: ContentShapeId;
  readonly label: string;
}[] = [
  { id: "list", label: "A list" },
  { id: "two_answer_question", label: "A question with two answers" },
  { id: "before_and_after", label: "A before and after" },
  { id: "photo_one_line", label: "A photo with one line" },
  { id: "ranking", label: "A ranking" },
  { id: "tiny_story_dialogue", label: "A tiny story with dialogue" },
  { id: "table", label: "A table" },
  { id: "wrong_instruction", label: 'A "wrong instruction"' },
  { id: "price_breakdown", label: "A price breakdown" },
  { id: "letter_to_someone", label: "A letter to someone" },
  { id: "quadrant_chart", label: "A 2x2 quadrant chart" },
];

export interface ViralFormatCriteriaInput {
  readonly oneSecondGrasp: boolean;
  readonly selfLocation: boolean;
  readonly slightlyWrong: boolean;
  readonly oneToOneSendable: boolean;
  readonly tuesdayPotatoRepeatable: boolean;
}

export type ViralFormatVerdict = "repeatable_format" | "one_off_hit" | "needs_work";

export interface ViralFormatScorecard {
  readonly score: number;
  readonly total: 5;
  readonly verdict: ViralFormatVerdict;
  readonly missingCriteria: readonly (keyof ViralFormatCriteriaInput)[];
  readonly summary: string;
}

export type RepurposePivotKind =
  | "change_person"
  | "change_shape"
  | "change_side"
  | "change_size"
  | "answer_best_comment";

export interface RepurposeSourceInput {
  readonly title: string;
  readonly coreIdea: string;
  readonly currentPerson?: string;
  readonly currentShape?: ContentShapeId;
  readonly bestComment?: string;
}

export interface RepurposePivotBrief {
  readonly kind: RepurposePivotKind;
  readonly label: string;
  readonly prompt: string;
  readonly suggestedAngles: readonly string[];
}

export type SelfQuoteTimingStatus =
  | "too_early_within_ttl"
  | "before_prime_window"
  | "prime_window"
  | "overdue_still_ok";

export interface SelfQuoteTimingResult {
  readonly ageDays: number;
  readonly status: SelfQuoteTimingStatus;
  readonly recommended: boolean;
  readonly message: string;
}

export const FOR_YOU_TTL_DAYS = 2;
export const SELF_QUOTE_WINDOW_MIN_DAYS = 4;
export const SELF_QUOTE_WINDOW_MAX_DAYS = 7;

export function scoreViralFormat(criteria: ViralFormatCriteriaInput): ViralFormatScorecard {
  const entries: readonly (readonly [keyof ViralFormatCriteriaInput, boolean])[] = [
    ["oneSecondGrasp", criteria.oneSecondGrasp],
    ["selfLocation", criteria.selfLocation],
    ["slightlyWrong", criteria.slightlyWrong],
    ["oneToOneSendable", criteria.oneToOneSendable],
    ["tuesdayPotatoRepeatable", criteria.tuesdayPotatoRepeatable],
  ];

  const missingCriteria = entries.filter(([, passed]) => !passed).map(([key]) => key);
  const score = 5 - missingCriteria.length;

  let verdict: ViralFormatVerdict;
  let summary: string;
  if (score >= 4 && criteria.tuesdayPotatoRepeatable) {
    verdict = "repeatable_format";
    summary =
      score === 5
        ? "5/5 repeatable format — make 20 of these before changing shapes."
        : `${String(score)}/5 repeatable format — ship it and tighten the missing criterion (${missingCriteria.join(", ")}).`;
  } else if (score >= 3 && !criteria.tuesdayPotatoRepeatable) {
    verdict = "one_off_hit";
    summary =
      "Looks like a one-off lucky hit, not a Tuesday-potato repeatable format yet. Simplify production so you can change the topic and keep the shape.";
  } else {
    verdict = "needs_work";
    summary = `Only ${String(score)}/5 viral format criteria met. Missing: ${missingCriteria.join(", ")}.`;
  }

  return { score, total: 5, verdict, missingCriteria, summary };
}

function buildFirstThreePivots(
  title: string,
  coreIdea: string,
  currentPerson: string,
  currentShape: ContentShapeId,
): readonly RepurposePivotBrief[] {
  const alternateShapes = CONTENT_SHAPES.filter((shape) => shape.id !== currentShape)
    .slice(0, 4)
    .map((shape) => shape.label);
  return [
    {
      kind: "change_person",
      label: "1. Change the person",
      prompt: `Keep "${title}" (${coreIdea}), but rewrite it for a different person than ${currentPerson}.`,
      suggestedAngles: [
        "Next life/career stage (e.g. beginner -> veteran, babies -> teens)",
        "The other person in the room (e.g. partner, boss, client, customer)",
        "The exhausted/skeptical version of the same person",
      ],
    },
    {
      kind: "change_shape",
      label: "2. Change the shape",
      prompt: `Rebuild "${title}" in a completely different shape instead of ${currentShape}.`,
      suggestedAngles: alternateShapes,
    },
    {
      kind: "change_side",
      label: "3. Change the side",
      prompt: `Flip the polarity of "${title}": turn "what worked" into "what I'd never do/buy again" (or vice versa).`,
      suggestedAngles: [
        "What I'd never pay for again",
        "The single mistake that ruined this for me",
        "What everyone recommends that actually failed",
      ],
    },
  ];
}

export function generateOneToFivePivots(
  source: RepurposeSourceInput,
): readonly RepurposePivotBrief[] {
  const title = normalizeWhitespace(source.title);
  const coreIdea = normalizeWhitespace(source.coreIdea);
  const currentPerson =
    source.currentPerson !== undefined && source.currentPerson.trim().length > 0
      ? source.currentPerson.trim()
      : "the original audience";
  const currentShape = source.currentShape ?? "list";
  const commentAngle =
    source.bestComment !== undefined && source.bestComment.trim().length > 0
      ? `Quote/top-load this comment and answer it in public: "${normalizeWhitespace(source.bestComment)}"`
      : "Pick the sharpest disagreement or correction from the replies, put it at the top, and answer it in public.";

  return [
    ...buildFirstThreePivots(title, coreIdea, currentPerson, currentShape),
    {
      kind: "change_size",
      label: "4. Change the size",
      prompt: `Zoom radically in or out on "${title}": turn 10–20 rules into the 1 rule that mattered (or expand 1 point into a concrete breakdown).`,
      suggestedAngles: [
        "1-rule micro-post with one sharp number",
        "Expanded price/time breakdown with concrete receipts",
      ],
    },
    {
      kind: "answer_best_comment",
      label: "5. Answer the best comment",
      prompt: commentAngle,
      suggestedAngles: [
        "Lead with the exact objection word-for-word",
        "Concede where they are right, then add the concrete detail they missed",
      ],
    },
  ];
}

export function evaluateSelfQuoteTiming(
  publishedAtMs: number,
  nowMs: number,
): SelfQuoteTimingResult {
  const elapsedMs = Math.max(0, nowMs - publishedAtMs);
  const ageDays = Number((elapsedMs / (24 * 60 * 60 * 1000)).toFixed(2));

  if (ageDays < FOR_YOU_TTL_DAYS) {
    return {
      ageDays,
      status: "too_early_within_ttl",
      recommended: false,
      message: `Original post is only ${String(ageDays)}d old (still inside the 48h For You TTL). Wait until Day +4 to +7 to self-quote with a sharper angle.`,
    };
  }
  if (ageDays < SELF_QUOTE_WINDOW_MIN_DAYS) {
    return {
      ageDays,
      status: "before_prime_window",
      recommended: false,
      message: `Post is ${String(ageDays)}d old (past 48h TTL, before prime window) — wait until Day +4 to +7 for maximum delayed self-quote lift.`,
    };
  }
  if (ageDays <= SELF_QUOTE_WINDOW_MAX_DAYS) {
    return {
      ageDays,
      status: "prime_window",
      recommended: true,
      message: `Prime delayed self-quote window (Day +${String(Math.floor(ageDays))}). Quote it with a sharper list or the detail you left out.`,
    };
  }
  return {
    ageDays,
    status: "overdue_still_ok",
    recommended: true,
    message: `Post is ${String(Math.floor(ageDays))}d old (well past 48h TTL). Safe to self-quote or resurrect — nobody remembers your earlier post.`,
  };
}
