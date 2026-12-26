import { COMMON_STOP_WORDS, countWords, normalizeWhitespace, tokenizeWords } from "./shared.js";

export const NOT_INTERESTED_WEIGHT = -61.8 as const;

export interface DishwasherClarityResult {
  readonly passed: boolean;
  readonly score: number;
  readonly wordCount: number;
  readonly charCount: number;
  readonly mobileFoldSafe: boolean;
  readonly jargonHits: readonly string[];
  readonly issues: readonly string[];
}

export interface HookPayoffResult {
  readonly passed: boolean;
  readonly baitAndSwitchRisk: boolean;
  readonly notInterestedPenaltyWeight: -61.8;
  readonly line1HasStrongPromise: boolean;
  readonly line2DeliversConcretePayoff: boolean;
  readonly issues: readonly string[];
}

export interface MilestoneReactionResult {
  readonly isMilestone: boolean;
  readonly hasHumanReaction: boolean;
  readonly needsUnimpressedPersonReframe: boolean;
  readonly detectedMilestones: readonly string[];
  readonly reframePrompt: string | null;
}

const JARGON_WORDS: readonly string[] = [
  "synergy",
  "synergistic",
  "paradigm",
  "methodology",
  "optimization",
  "leveraging",
  "stakeholder",
  "stakeholders",
  "ecosystem",
  "implementation",
  "architectural",
  "disruptive",
  "transformational",
  "holistic",
  "granular",
  "bandwidth",
  "deliverables",
  "operationalize",
  "monetization",
  "hypergrowth",
];

const COMMA_RE = /,/gu;
const STRONG_PROMISE_RE =
  /\b(?:don'?t|stop|never|worst|overrated|cooked|lie|lying|wrong|ruined|stupid|shitty|secret|nobody\s+tells|quit|fired|broke|cost\s+me)\b|\$\d+|\d+%/iu;

const HUG_OR_BAIT_RE =
  /\b(?:just\s+kidding|actually\s+both\s+are\s+fine|everyone'?s\s+journey\s+is\s+different|at\s+the\s+end\s+of\s+the\s+day|we\s+can\s+all\s+agree|it\s+all\s+depends|subscribe\s+to\s+my|buy\s+my\s+course|check\s+out\s+my\s+newsletter|before\s+we\s+begin|first,?\s+let'?s\s+define|a\s+thread|here'?s\s+a\s+thread)\b/iu;

const CONCRETE_PAYOFF_RE =
  /\d+|\$|€|£|\b(?:because|instead|here(?:'s|\s+is)|rule|step|bought|spent|paid|got|cost|mattress|floor|sleep|quit|tried|sold|built|made|lost|cut|saved|stopped)\b/iu;

const MILESTONE_CURRENCY_RE =
  /(?:\b(?:earn(?:ed|ing|ings)?|payouts?|revenue|sales|sold|hit|reached|crossed|passed|mrr|arr)\b(?:\s+(?:over|nearly|almost|of|in|at|my|our|total|monthly|annual))?[:\s-]*(?:\$|€|£)\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[kKmMbB]?|(?:\$|€|£)\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[kKmMbB]?\s+(?:in\s+)?(?:earnings?|payouts?|revenue|sales|mrr|arr)\b)/giu;

const MILESTONE_METRIC_RE =
  /(?:\b\d[\d,.]*[kKmM]\s+(?:followers|views|impressions|users|subscribers|downloads|revenue|mrr|arr)\b|\b(?:first(?:-ever)?\s+(?:x\s+)?payout|hit\s+\d|reached\s+\d|crossed\s+\d|passed\s+\d|sold\s+my\s+company|revenue\s+milestone|new\s+followers)\b)/giu;

const HUMAN_REACTION_RE =
  /\b(?:kids?|daughter|son|wife|husband|partner|mom|mother|dad|father|grandmother|grandma|grandpa|neighbor|friend|barista|driver|boss|coworker|dog|cat|said|asked|told\s+me|laughed|rolled\s+her\s+eyes|rolled\s+his\s+eyes|didn'?t\s+care|unimpressed|finally\s+believe|brings\s+it\s+up)\b/iu;

function evaluateLengthPenalties(
  normalized: string,
  words: readonly string[],
  issues: string[],
): number {
  let penalty = 0;
  if (words.length > 24) {
    penalty += 35;
    issues.push(
      `Line 1 has ${String(words.length)} words — too long to parse with a dishwasher running and a child in the room (aim <=18 words).`,
    );
  } else if (words.length > 18) {
    penalty += 15;
    issues.push(
      `Line 1 has ${String(words.length)} words — tighten toward <=18 words for instant scan.`,
    );
  }
  if (normalized.length > 125) {
    penalty += 20;
    issues.push(
      `Line 1 is ${String(normalized.length)} characters and risks wrapping behind mobile "Show more".`,
    );
  }
  const commaCount = (normalized.match(COMMA_RE) ?? []).length;
  if (commaCount >= 3 || normalized.includes(";") || normalized.includes("(")) {
    penalty += 20;
    issues.push("Too many clauses or nested punctuation — simplify into one blunt sentence.");
  }
  return penalty;
}

export function checkDishwasherClarity(firstLine: string): DishwasherClarityResult {
  const normalized = normalizeWhitespace(firstLine);
  if (normalized.length === 0) {
    return {
      passed: false,
      score: 0,
      wordCount: 0,
      charCount: 0,
      mobileFoldSafe: false,
      jargonHits: [],
      issues: ["First line is empty — on mobile, Line 1 is the whole post."],
    };
  }

  const words = tokenizeWords(normalized);
  const issues: string[] = [];
  let score = 100 - evaluateLengthPenalties(normalized, words, issues);

  const lowerWords = new Set(words.map((word) => word.toLowerCase()));
  const jargonHits = JARGON_WORDS.filter((word) => lowerWords.has(word));
  if (jargonHits.length > 0) {
    score -= 25 * jargonHits.length;
    issues.push(`Cut heavy jargon (${jargonHits.join(", ")}) — use plain dinner-table words.`);
  }

  const avgWordLength =
    words.length === 0 ? 0 : words.reduce((sum, word) => sum + word.length, 0) / words.length;
  if (avgWordLength > 6.8 && words.length >= 6) {
    score -= 15;
    issues.push(
      "Average word length is dense — swap polysyllabic words for shorter everyday words.",
    );
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  return {
    passed: clampedScore >= 70 && words.length <= 24 && jargonHits.length === 0,
    score: clampedScore,
    wordCount: words.length,
    charCount: normalized.length,
    mobileFoldSafe: normalized.length <= 125,
    jargonHits,
    issues,
  };
}

function shareMeaningfulToken(left: string, right: string): boolean {
  const leftTokens = new Set(
    tokenizeWords(left.toLowerCase()).filter(
      (word) => word.length >= 4 && !COMMON_STOP_WORDS.has(word),
    ),
  );
  if (leftTokens.size === 0) {
    return false;
  }
  return tokenizeWords(right.toLowerCase()).some((word) => leftTokens.has(word));
}

function collectPayoffIssues(
  hasBaitOrHug: boolean,
  line2TooShort: boolean,
  hasConcretePayoff: boolean,
  hasContinuity: boolean,
): string[] {
  const issues: string[] = [];
  if (hasBaitOrHug) {
    issues.push(
      'Bait-and-switch risk: Line 2 softens or stalls after the hook ("promises a fight, delivers a hug") — invites the -61.8 "Not interested" tap.',
    );
  }
  if (line2TooShort) {
    issues.push("Line 2 is too thin to pay off Line 1 — deliver the concrete reason or next step.");
  }
  if (!hasConcretePayoff && !hasContinuity) {
    issues.push(
      "Line 2 feels disconnected from Line 1 — connect directly to the hook with a concrete fact, action, or reason.",
    );
  }
  return issues;
}

export function checkHookPayoff(line1: string, line2: string): HookPayoffResult {
  const first = normalizeWhitespace(line1);
  const second = normalizeWhitespace(line2);
  const line1HasStrongPromise = STRONG_PROMISE_RE.test(first);

  if (first.length === 0 || second.length === 0) {
    return {
      passed: false,
      baitAndSwitchRisk: first.length > 0 && line1HasStrongPromise,
      notInterestedPenaltyWeight: NOT_INTERESTED_WEIGHT,
      line1HasStrongPromise,
      line2DeliversConcretePayoff: false,
      issues: [
        first.length === 0
          ? "Line 1 is missing."
          : "Line 2 is empty — add the immediate payoff so Line 2 pays for Line 1.",
      ],
    };
  }

  const hasBaitOrHug = HUG_OR_BAIT_RE.test(second);
  const hasConcretePayoff = CONCRETE_PAYOFF_RE.test(second);
  const hasContinuity = shareMeaningfulToken(first, second);
  const line2TooShort = countWords(second) < 4;
  const issues = collectPayoffIssues(hasBaitOrHug, line2TooShort, hasConcretePayoff, hasContinuity);
  const line2DeliversConcretePayoff =
    !hasBaitOrHug && !line2TooShort && (hasConcretePayoff || hasContinuity);

  return {
    passed: issues.length === 0 && line2DeliversConcretePayoff,
    baitAndSwitchRisk:
      hasBaitOrHug || (line1HasStrongPromise && !hasConcretePayoff && !hasContinuity),
    notInterestedPenaltyWeight: NOT_INTERESTED_WEIGHT,
    line1HasStrongPromise,
    line2DeliversConcretePayoff,
    issues,
  };
}

export function detectUnimpressedPersonMilestone(text: string): MilestoneReactionResult {
  const normalized = normalizeWhitespace(text);
  const rawMatches = [
    ...(normalized.match(MILESTONE_CURRENCY_RE) ?? []),
    ...(normalized.match(MILESTONE_METRIC_RE) ?? []),
  ];
  const detectedMilestones = [...new Set(rawMatches.map((item) => item.trim()))];
  const isMilestone = detectedMilestones.length > 0;
  const hasHumanReaction = HUMAN_REACTION_RE.test(normalized);
  const needsUnimpressedPersonReframe = isMilestone && !hasHumanReaction;

  return {
    isMilestone,
    hasHumanReaction,
    needsUnimpressedPersonReframe,
    detectedMilestones,
    reframePrompt: needsUnimpressedPersonReframe
      ? "You led with a number, and numbers belong only to the person who has them. Find the person in your house who isn't impressed by this result — the post is standing right behind them."
      : null,
  };
}
