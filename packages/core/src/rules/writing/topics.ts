import { normalizeWhitespace, tokenizeWords } from "./shared.js";

export const LIFE_INTERVIEW_PROMPT =
  "Interview me. Ask one question at a time about my childhood, my jobs, my money mistakes, my family, what I believed at 20 and what I refuse to do now. When an answer sounds unusual, dig into it. Don't compliment me.";

export const LIFE_INTERVIEW_STARTER_QUESTIONS: readonly string[] = [
  "What did you pay too much for, and what did it teach you?",
  "What does everyone in your job know that nobody outside believes?",
  "What do you do differently from your parents, on purpose?",
  "What did you quit, and what happened the week after?",
  "What do people always ask you at dinner?",
  "Which rule do you break every week?",
  "What took you five years to understand and takes one minute to explain?",
  "When were you completely, publicly wrong?",
  "What do you own that's embarrassing and works perfectly?",
  "What would you tell yourself on the first day of this job, this marriage, this illness, this city?",
];

export type TopicPillarCategory = "money" | "love" | "arguing" | "custom";

export const TOPIC_PILLAR_FALLBACK_PROMPTS: readonly {
  readonly category: Exclude<TopicPillarCategory, "custom">;
  readonly prompt: string;
}[] = [
  { category: "money", prompt: "One thing you do for money" },
  { category: "love", prompt: "One thing you do for love" },
  { category: "arguing", prompt: "One thing you can't stop arguing about" },
];

export const MIN_TOPIC_PILLARS = 1;
export const MAX_TOPIC_PILLARS = 3;

export interface TopicPillarInput {
  readonly label: string;
  readonly category?: TopicPillarCategory;
  readonly keywords?: readonly string[];
}

export interface TopicPillarValidation {
  readonly valid: boolean;
  readonly count: number;
  readonly isOptimalThree: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface OffPillarAlertResult {
  readonly matchesActivePillar: boolean;
  readonly matchedPillars: readonly string[];
  readonly looksLikeGenericOpinion: boolean;
  readonly hasLivedExperienceSignal: boolean;
  readonly alert: boolean;
  readonly severity: "none" | "warning" | "high";
  readonly message: string;
}

const OPINION_FRAMING_RE =
  /\b(?:i\s+think|in\s+my\s+opinion|my\s+take\s+on|hot\s+take|central\s+banks?|elections?|macro(?:economics)?|geopolitics|interest\s+rates|crypto\s+is|ai\s+will\s+replace|society\s+is|everyone\s+is\s+wrong\s+about)\b/iu;

const LIVED_EXPERIENCE_RE =
  /\b(?:i\s+(?:paid|built|quit|sold|spent|lost|learned|tried|worked|lived|drove|failed|made)|we\s+(?:paid|built|quit|sold|spent|tried|did)|my\s+(?:kids?|wife|husband|father|mother|company|startup|boss|job|team|family|house|car)|after\s+\d+\s+(?:years?|months?|days?|kids?|companies)|last\s+(?:week|month|year|june|night))\b/iu;

const STOP_WORDS: ReadonlySet<string> = new Set([
  "the",
  "and",
  "for",
  "with",
  "about",
  "from",
  "into",
  "your",
  "this",
  "that",
  "in",
  "on",
  "of",
  "to",
  "a",
  "an",
  "is",
  "are",
]);

function extractPillarTerms(pillar: TopicPillarInput): string[] {
  const rawTerms = [pillar.label, ...(pillar.keywords ?? [])];
  const terms = new Set<string>();
  for (const raw of rawTerms) {
    for (const token of tokenizeWords(raw.toLowerCase())) {
      if (token.length >= 3 && !STOP_WORDS.has(token)) {
        terms.add(token);
      }
    }
  }
  return [...terms];
}

export function validateTopicPillars(pillars: readonly TopicPillarInput[]): TopicPillarValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();

  if (pillars.length < MIN_TOPIC_PILLARS) {
    errors.push("Lock at least 1 topic pillar (target 3: Money / Love / Can't Stop Arguing).");
  }
  if (pillars.length > MAX_TOPIC_PILLARS) {
    errors.push(
      `Too many topic pillars (${String(pillars.length)}). Maximum is 3 — nine topics mean nobody can describe you.`,
    );
  }

  for (const pillar of pillars) {
    const normalized = normalizeWhitespace(pillar.label).toLowerCase();
    if (normalized.length === 0) {
      errors.push("Topic pillar label cannot be empty.");
      continue;
    }
    if (seen.has(normalized)) {
      errors.push(`Duplicate topic pillar "${pillar.label}". Each pillar must be distinct.`);
    }
    seen.add(normalized);
  }

  if (errors.length === 0 && pillars.length === 1) {
    warnings.push(
      "One topic gets stale by week two. Add up to 3 topics so you have a place to go when one is tired.",
    );
  } else if (errors.length === 0 && pillars.length === 2) {
    warnings.push(
      "Consider adding a 3rd pillar (e.g. one for money, one for love, one you can't stop arguing about).",
    );
  }

  return {
    valid: errors.length === 0,
    count: pillars.length,
    isOptimalThree: errors.length === 0 && pillars.length === MAX_TOPIC_PILLARS,
    errors,
    warnings,
  };
}

function resolveOffPillarSeverity(
  matchesActivePillar: boolean,
  hasActivePillars: boolean,
  looksLikeGenericOpinion: boolean,
  hasLivedExperienceSignal: boolean,
  pillarLabels: string,
): {
  readonly alert: boolean;
  readonly severity: "none" | "warning" | "high";
  readonly message: string;
} {
  if (!matchesActivePillar && looksLikeGenericOpinion && !hasLivedExperienceSignal) {
    return {
      alert: true,
      severity: "high",
      message:
        "Off-pillar opinion alert: this sits outside your locked pillars and reads like a generic opinion (757 median views vs 1.15M for lived life).",
    };
  }
  if (!matchesActivePillar && hasActivePillars) {
    return {
      alert: true,
      severity: "warning",
      message: `Off-pillar draft: none of your locked pillars (${pillarLabels}) matched.`,
    };
  }
  if (looksLikeGenericOpinion && !hasLivedExperienceSignal) {
    return {
      alert: true,
      severity: "warning",
      message:
        "Opinion without lived proof: anchor this in one concrete story or number from your own life.",
    };
  }
  return {
    alert: false,
    severity: "none",
    message: "Grounded in your locked pillars and lived experience.",
  };
}

export function checkOffPillarOpinion(
  text: string,
  activePillars: readonly TopicPillarInput[],
): OffPillarAlertResult {
  const normalized = normalizeWhitespace(text);
  const lower = normalized.toLowerCase();
  const matchedPillars = activePillars
    .filter((pillar) => extractPillarTerms(pillar).some((term) => lower.includes(term)))
    .map((pillar) => pillar.label);

  const matchesActivePillar = activePillars.length > 0 && matchedPillars.length > 0;
  const looksLikeGenericOpinion = OPINION_FRAMING_RE.test(normalized);
  const hasLivedExperienceSignal = LIVED_EXPERIENCE_RE.test(normalized);
  const outcome = resolveOffPillarSeverity(
    matchesActivePillar,
    activePillars.length > 0,
    looksLikeGenericOpinion,
    hasLivedExperienceSignal,
    activePillars.map((pillar) => pillar.label).join(", "),
  );

  return {
    matchesActivePillar,
    matchedPillars,
    looksLikeGenericOpinion,
    hasLivedExperienceSignal,
    ...outcome,
  };
}
