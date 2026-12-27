import { countWords, normalizeWhitespace } from "./shared.js";

export type MovingTrainStatus = "moving_train" | "slowing" | "station";

export interface MovingTrainQuoteInput {
  readonly sourceAgeMinutes: number;
  readonly sourceIsClimbing: boolean;
  readonly topic: string;
  readonly topicHasPulse?: boolean;
  readonly quoteText: string;
  readonly canStayForFirst20Replies: boolean;
  readonly sourceQuotesCount?: number;
  readonly sourceViews?: number;
}

export interface SourceDeduplicationWarning {
  readonly saturated: boolean;
  readonly sourceQuotesCount: number | null;
  readonly sourceViews: number | null;
  readonly reason: string | null;
  readonly recommendation: string | null;
}

export interface MovingTrainCheck {
  readonly key:
    | "stillClimbingUnder2h"
    | "topicWithPulse"
    | "bringsSpecificValue"
    | "standaloneReadable"
    | "picksASide"
    | "stayForFirst20Replies";
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface MovingTrainQuoteValidation {
  readonly passed: boolean;
  readonly trainStatus: MovingTrainStatus;
  readonly score: number;
  readonly total: 6;
  readonly checks: readonly MovingTrainCheck[];
  readonly nextDaySelfQuotePrompt: string;
  readonly sourceDeduplicationWarning: SourceDeduplicationWarning;
}

export const MOVING_TRAIN_MAX_MINUTES = 120;
export const STATION_MIN_MINUTES = 360;
export const CROWDED_QUOTE_THRESHOLD = 50;
export const VIRAL_SATURATION_VIEWS_THRESHOLD = 250_000;

const PULSE_TOPICS_RE =
  /\b(?:money|salary|income|rent|house|housing|price|cost|budget|love|marriage|wife|husband|dating|kids?|parenting|baby|family|status|cars?|cities|city|travel|move|career|job|work|startup|founder|ai|tech|health|sleep|food|age|40|30|20)\b/iu;
const GENERIC_NOD_RE =
  /^(?:interesting\s+perspective|great\s+point|so\s+true|100%|this!?|facts!?|well\s+said|spot\s+on|couldn'?t\s+agree\s+more|good\s+read|worth\s+reading|love\s+this|totally\s+agree)[!.\s]*$/iu;
const FENCE_SITTING_RE =
  /\b(?:interesting\s+perspective|both\s+sides\s+(?:have|make)\s+a\s+point|on\s+one\s+hand|food\s+for\s+thought|it\s+depends|hard\s+to\s+say|maybe\s+both|fair\s+points\s+all\s+around)\b/iu;
const DANGLING_CONTEXT_RE =
  /^(?:this\.?|look\s+at\s+this|read\s+this|read\s+the\s+above|exactly\s+what\s+(?:he|she|they)\s+said|same\.?|real\.?|true\.?)$/iu;
const VALUE_SIGNAL_RE =
  /\d+|\$|€|£|\b(?:no,|yes,|wrong|actually|except|because|we\s+tried|i\s+tried|my\s+|never|always|overrated|underrated|cost|paid|quit|built|lost|saved)\b/iu;
const STANCE_SIGNAL_RE =
  /\b(?:no\b|wrong|right|better|worse|best|worst|never|always|overrated|underrated|disagree|agree\s+except|stop|don'?t|only|actually|truth|lie|scam|beats|worth|not\s+worth|missing|forgot)\b/iu;

function resolveTrainStatus(ageMinutes: number, sourceIsClimbing: boolean): MovingTrainStatus {
  if (ageMinutes < MOVING_TRAIN_MAX_MINUTES && sourceIsClimbing) {
    return "moving_train";
  }
  if (ageMinutes < STATION_MIN_MINUTES && sourceIsClimbing) {
    return "slowing";
  }
  return "station";
}

function buildTrainAgeDetail(
  trainStatus: MovingTrainStatus,
  ageMinutes: number,
  sourceIsClimbing: boolean,
): string {
  if (trainStatus === "moving_train") {
    return `Moving train (${String(ageMinutes)}m old and climbing).`;
  }
  if (trainStatus === "slowing") {
    return `Train is slowing (${String(ageMinutes)}m old — past the 2h prime window).`;
  }
  return `This is a station (${String(ageMinutes)}m old${sourceIsClimbing ? "" : ", not climbing"}). Skip and find a <2h climbing post.`;
}

function makeCheck(
  key: MovingTrainCheck["key"],
  label: string,
  passed: boolean,
  passText: string,
  failText: string,
): MovingTrainCheck {
  return { key, label, passed, detail: passed ? passText : failText };
}

function buildQuoteStanceChecks(
  quoteText: string,
  isGenericNod: boolean,
  canStayForFirst20Replies: boolean,
): readonly MovingTrainCheck[] {
  const standalone =
    quoteText.length > 0 && !DANGLING_CONTEXT_RE.test(quoteText) && countWords(quoteText) >= 5;
  const picksASide =
    quoteText.length > 0 &&
    !FENCE_SITTING_RE.test(quoteText) &&
    !isGenericNod &&
    STANCE_SIGNAL_RE.test(quoteText);

  return [
    makeCheck(
      "standaloneReadable",
      "Works alone without opening the original",
      standalone,
      "Quote stands on its own.",
      "Rewrite so someone who never clicks the quoted post still gets the full point.",
    ),
    makeCheck(
      "picksASide",
      "Picks a clear side",
      picksASide,
      "Takes a clear stance.",
      '"Interesting perspective" never made anyone\'s heart beat faster — pick a side.',
    ),
    makeCheck(
      "stayForFirst20Replies",
      "Can stay for the first 20 replies",
      canStayForFirst20Replies,
      "Ready to stay for the first 20 replies.",
      "Only quote if you can stay for the argument — the first 20 replies are why you did it.",
    ),
  ];
}

function buildQuoteContentChecks(
  topic: string,
  quoteText: string,
  topicHasPulse: boolean | undefined,
  canStayForFirst20Replies: boolean,
): readonly MovingTrainCheck[] {
  const pulse =
    topicHasPulse === true ||
    (topicHasPulse !== false && PULSE_TOPICS_RE.test(`${topic} ${quoteText}`));
  const isGenericNod = quoteText.length === 0 || GENERIC_NOD_RE.test(quoteText);
  const bringsValue = !isGenericNod && VALUE_SIGNAL_RE.test(quoteText);

  return [
    makeCheck(
      "topicWithPulse",
      "Topic with a pulse",
      pulse,
      "Topic touches an active human nerve (money, love, status, cars, cities, kids, work).",
      "Topic looks cold/dry — nobody jumps on a train to a tax seminar.",
    ),
    makeCheck(
      "bringsSpecificValue",
      "Brings a number, story, joke, or concrete why",
      bringsValue,
      "Adds concrete value rather than a generic nod.",
      'Add a concrete number, 1-line story, or "no, and here\'s why" — a nod could fit on any post.',
    ),
    ...buildQuoteStanceChecks(quoteText, isGenericNod, canStayForFirst20Replies),
  ];
}

function evaluateSourceDeduplicationWarning(
  sourceQuotesCount: number | undefined,
  sourceViews: number | undefined,
): SourceDeduplicationWarning {
  const quotes =
    sourceQuotesCount !== undefined && Number.isFinite(sourceQuotesCount)
      ? Math.max(0, Math.floor(sourceQuotesCount))
      : null;
  const views =
    sourceViews !== undefined && Number.isFinite(sourceViews)
      ? Math.max(0, Math.floor(sourceViews))
      : null;
  const crowdedByQuotes = quotes !== null && quotes >= CROWDED_QUOTE_THRESHOLD;
  const crowdedByViews = views !== null && views >= VIRAL_SATURATION_VIEWS_THRESHOLD;

  if (!crowdedByQuotes && !crowdedByViews) {
    return {
      saturated: false,
      sourceQuotesCount: quotes,
      sourceViews: views,
      reason: null,
      recommendation: null,
    };
  }

  const triggerText = crowdedByQuotes
    ? `Already has ${String(quotes)} quotes (>=${String(CROWDED_QUOTE_THRESHOLD)})`
    : `Already at ${String(views)} views (viral saturation >=${String(VIRAL_SATURATION_VIEWS_THRESHOLD)})`;

  return {
    saturated: true,
    sourceQuotesCount: quotes,
    sourceViews: views,
    reason: `${triggerText}. X's source deduplication rule keeps only 1 post per feed sharing the same quoted post, image file, or video file — the top scorer wins and the rest are hidden.`,
    recommendation:
      "Borrow the format, bring your own story. Write an original standalone post with your own lived detail and original media instead of quoting a crowded viral post.",
  };
}

export function validateMovingTrainQuote(input: MovingTrainQuoteInput): MovingTrainQuoteValidation {
  const quoteText = normalizeWhitespace(input.quoteText);
  const topic = normalizeWhitespace(input.topic);
  const ageMinutes = Math.max(0, input.sourceAgeMinutes);
  const trainStatus = resolveTrainStatus(ageMinutes, input.sourceIsClimbing);
  const stillClimbing = trainStatus === "moving_train";

  const ageCheck: MovingTrainCheck = {
    key: "stillClimbingUnder2h",
    label: "Source post is <2h old and climbing (train, not station)",
    passed: stillClimbing,
    detail: buildTrainAgeDetail(trainStatus, ageMinutes, input.sourceIsClimbing),
  };

  const checks: readonly MovingTrainCheck[] = [
    ageCheck,
    ...buildQuoteContentChecks(
      topic,
      quoteText,
      input.topicHasPulse,
      input.canStayForFirst20Replies,
    ),
  ];
  const score = checks.filter((check) => check.passed).length;
  const sourceDeduplicationWarning = evaluateSourceDeduplicationWarning(
    input.sourceQuotesCount,
    input.sourceViews,
  );

  return {
    passed: score === checks.length,
    trainStatus,
    score,
    total: 6,
    checks,
    nextDaySelfQuotePrompt:
      "If this quote takes off, quote your own post tomorrow with the one thing you left out.",
    sourceDeduplicationWarning,
  };
}
