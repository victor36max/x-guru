import { getFirstLine, normalizeWhitespace } from "./shared.js";

export interface TurnTheChairPair {
  readonly aboutMe: string;
  readonly aboutYou: string;
}

export const TURN_THE_CHAIR_EXAMPLES: readonly TurnTheChairPair[] = [
  { aboutMe: "What I learned living in 34 countries", aboutYou: "How cooked is your country?" },
  { aboutMe: "My marriage after four kids", aboutYou: "How cooked is your wife" },
  { aboutMe: "I turned 43", aboutYou: "How cooked is your life after 40" },
  {
    aboutMe: "I sold two companies",
    aboutYou: "What nobody tells you the morning after you sell",
  },
  {
    aboutMe: "I work from the road",
    aboutYou: "How to look like you're working when the kids are in the pool",
  },
  { aboutMe: "What I think about cars", aboutYou: "The most overrated cars" },
];

export type ChairPostKind =
  | "original"
  | "intro"
  | "milestone"
  | "quote"
  | "v2"
  | "self_quote"
  | "lets_connect";

export interface ChairDetectionOptions {
  readonly postKind?: ChairPostKind;
}

export interface ChairDirectionResult {
  readonly exempt: boolean;
  readonly exemptionReason: string | null;
  readonly needsTurn: boolean;
  readonly firstLine: string;
  readonly firstLineOpenerMatch: string | null;
  readonly firstPersonCount: number;
  readonly secondPersonCount: number;
  readonly suggestions: readonly string[];
  readonly rewritePrompt: string | null;
}

const FIRST_PERSON_WORD_RE = /\b(?:i|i'm|i've|i'd|i'll|my|mine|myself|me)\b/giu;
const SECOND_PERSON_WORD_RE = /\b(?:you|your|you're|you've|you'd|you'll|yourself)\b/giu;
const FIRST_PERSON_TEST_RE = /\b(?:i|i'm|i've|i'd|i'll|my|mine|myself|me)\b/iu;
const SECOND_PERSON_TEST_RE = /\b(?:you|your|you're|you've|you'd|you'll|yourself)\b/iu;
const SELF_CENTERED_OPENER_RE =
  /^(?:what\s+i\s+(?:learned|think|noticed|discovered)|how\s+i\s+\w+|why\s+i\s+\w+|my\s+(?:marriage|life|journey|experience|story|thoughts?|take|morning|routine|career)|i\s+(?:turned|sold|work|built|lived|think|learned|started|launched|decided|realized|believe))\b/iu;

export function buildTurnTheChairPrompt(draft: string, topic?: string): string {
  const normalizedDraft = normalizeWhitespace(draft);
  const examplesBlock = TURN_THE_CHAIR_EXAMPLES.map(
    (pair) => `- "${pair.aboutMe}" -> "${pair.aboutYou}"`,
  ).join("\n");

  const topicLine =
    topic !== undefined && topic.trim().length > 0 ? `Topic: ${topic.trim()}\n` : "";

  return [
    'Turn the chair around: make the reader ("you / your") the main character instead of the author ("I / my").',
    "People don't share a post to tell the world about you — they share it to say something about themselves.",
    "",
    "Reference transformations:",
    examplesBlock,
    "",
    `${topicLine}Original draft:`,
    normalizedDraft,
    "",
    'Give me 3 plain-English rewrites that keep the same lived experience but put "you / your" or a reader mirror in line 1.',
  ].join("\n");
}

function buildChairSuggestions(
  firstLineOpenerMatch: string | null,
  secondPersonCount: number,
): string[] {
  const suggestions: string[] = [];
  if (firstLineOpenerMatch !== null) {
    suggestions.push(
      `First line starts with "${firstLineOpenerMatch}" — flip it so the reader looks for themselves.`,
    );
  }
  if (secondPersonCount === 0) {
    suggestions.push(
      'Zero "you/your" references found — rewrite around the reader\'s situation ("How ___ is your ___?" or "What nobody tells you...").',
    );
  }
  return suggestions;
}

export function detectChairDirection(
  text: string,
  options: ChairDetectionOptions = {},
): ChairDirectionResult {
  const firstLine = getFirstLine(text);
  const postKind = options.postKind ?? "original";

  if (postKind === "intro" || postKind === "milestone") {
    return {
      exempt: true,
      exemptionReason:
        postKind === "intro"
          ? "Introductions stay about you (Ch 7 exception: people arrive for themselves and stay for you)."
          : "Milestones stay about you (Ch 7 exception).",
      needsTurn: false,
      firstLine,
      firstLineOpenerMatch: null,
      firstPersonCount: 0,
      secondPersonCount: 0,
      suggestions: [],
      rewritePrompt: null,
    };
  }

  const firstPersonCount = (text.match(FIRST_PERSON_WORD_RE) ?? []).length;
  const secondPersonCount = (text.match(SECOND_PERSON_WORD_RE) ?? []).length;
  const openerExec = SELF_CENTERED_OPENER_RE.exec(firstLine);
  const firstLineOpenerMatch = openerExec === null ? null : openerExec[0];

  const heavilySelfFocused =
    firstPersonCount >= 2 && secondPersonCount === 0 && FIRST_PERSON_TEST_RE.test(firstLine);
  const needsTurn =
    firstLine.length > 0 &&
    !SECOND_PERSON_TEST_RE.test(firstLine) &&
    (firstLineOpenerMatch !== null || heavilySelfFocused);

  return {
    exempt: false,
    exemptionReason: null,
    needsTurn,
    firstLine,
    firstLineOpenerMatch,
    firstPersonCount,
    secondPersonCount,
    suggestions: needsTurn ? buildChairSuggestions(firstLineOpenerMatch, secondPersonCount) : [],
    rewritePrompt: needsTurn ? buildTurnTheChairPrompt(text) : null,
  };
}
