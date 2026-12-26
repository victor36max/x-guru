import { countWords, normalizeWhitespace } from "./shared.js";

export type ReplyScaffoldId =
  | "number"
  | "exception"
  | "question"
  | "context_joke"
  | "one_line_story";

export interface ReplyScaffold {
  readonly id: ReplyScaffoldId;
  readonly name: string;
  readonly guidance: string;
  readonly example: string;
}

export const REPLY_SCAFFOLDS: readonly ReplyScaffold[] = [
  {
    id: "number",
    name: "The number",
    guidance: "Drop one concrete figure from your own experience.",
    example: "We tried this for six months. It cut our returns by a third.",
  },
  {
    id: "exception",
    name: "The exception",
    guidance: "Show where the rule bends or breaks in real life.",
    example: "True for a first child. By the fourth one you lose the manual.",
  },
  {
    id: "question",
    name: "The question",
    guidance: "Ask one specific question about what actually happened.",
    example: "What did you do in the first week?",
  },
  {
    id: "context_joke",
    name: "The joke that only works here",
    guidance: "If it would fit under any post, it does not fit under this one.",
    example: "If it would fit under any post, it doesn't fit under this one.",
  },
  {
    id: "one_line_story",
    name: "The story in one line",
    guidance: "Share one concrete human moment that can live alone.",
    example: "My father did exactly that and the neighbors still talk about it.",
  },
];

export const OPEN_DOOR_QUESTIONS: readonly string[] = [
  "Why?",
  "What happened then?",
  "What are you building?",
  "Which one would you pick?",
];

export const STRANGER_ROOM_STEPS: readonly {
  readonly step: 1 | 2 | 3 | 4;
  readonly title: string;
  readonly instruction: string;
}[] = [
  {
    step: 1,
    title: "Find an intro thread",
    instruction: 'Find a thread where people introduce themselves (or a "Let\'s connect" room).',
  },
  {
    step: 2,
    title: "Actually read it",
    instruction: "Read what the person wrote to the end before opening your mouth.",
  },
  {
    step: 3,
    title: "Follow first",
    instruction: "Follow them first before leaving your reply.",
  },
  {
    step: 4,
    title: "Ask one specific question",
    instruction: 'Reply with one question about what they said (e.g. "What are you building?").',
  },
];

export type ReplyLintCode =
  | "EMPTY_REPLY"
  | "GENERIC_SLOP"
  | "RECEPTIONIST_REPLY"
  | "NOT_STANDALONE"
  | "ROBOT_ROCKET_CLICHE";

export interface ReplyLintFinding {
  readonly code: ReplyLintCode;
  readonly severity: "error" | "warning";
  readonly message: string;
  readonly suggestion: string;
}

export interface ReplyLintResult {
  readonly passed: boolean;
  readonly isReceptionist: boolean;
  readonly isSlop: boolean;
  readonly hasOpenDoorQuestion: boolean;
  readonly detectedScaffold: ReplyScaffoldId | null;
  readonly findings: readonly ReplyLintFinding[];
}

const TRAILING_EMOJI_OR_PUNCT_RE =
  /(?:\s|[!.?]|[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0F])+$/u;

const GENERIC_SLOP_CORE_RE =
  /^(?:(?:great|nice|awesome|amazing|brilliant|fantastic|solid|good|incredible|fire|banger)\s+(?:post|thread|point|take|share|stuff|advice|chart|list|insights?)(?:,?\s*(?:bro|man|dude|mate|sir|my\s+friend|king))?|love\s+this|so\s+true|100%|this|facts|agreed|spot\s+on|well\s+said|preach|interesting\s+perspective|couldn'?t\s+agree\s+more|needed\s+this|saving\s+this|bookmarked)$/iu;

const RECEPTIONIST_CORE_RE =
  /^(?:(?:many\s+)?thanks(?:\s+(?:so\s+much|a\s+lot|a\s+ton|bro|man|dude|mate|for\s+sharing|for\s+this|for\s+the\s+kind\s+words))?|thank\s+you(?:\s+(?:so\s+much|very\s+much|for\s+sharing|for\s+this))?|appreciate\s+(?:it|this|you)(?:\s+so\s+much)?|glad\s+(?:you\s+liked\s+it|it\s+helped)|means\s+a\s+lot)$/iu;

const EMOJI_ONLY_RE = /^[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0F\s!?.]+$/u;
const ROBOT_ROCKET_END_RE = /🚀\s*$/u;
const NUMBER_RE =
  /\b\d+(?:[.,]\d+)?%?\b|\b(?:first|second|third|half|quarter|dozen|hundred|thousand)\b/iu;
const EXCEPTION_RE =
  /\b(?:except|unless|until|by\s+the\s+(?:second|third|fourth)|only\s+works|doesn'?t\s+work\s+(?:for|when)|true\s+for)\b/iu;
const STORY_RE =
  /\b(?:my\s+(?:father|mother|dad|mom|wife|husband|kid|son|daughter|boss|neighbor|friend)|last\s+(?:week|month|year)|we\s+tried|i\s+tried|happened\s+to\s+me)\b/iu;

export function getReplyScaffold(id: ReplyScaffoldId): ReplyScaffold {
  const found = REPLY_SCAFFOLDS.find((scaffold) => scaffold.id === id);
  if (found !== undefined) {
    return found;
  }
  throw new Error(`Unknown reply scaffold: ${id}`);
}

export function detectReplyScaffold(text: string): ReplyScaffoldId | null {
  const normalized = normalizeWhitespace(text);
  if (normalized.length === 0) {
    return null;
  }
  if (normalized.includes("?")) {
    return "question";
  }
  if (EXCEPTION_RE.test(normalized)) {
    return "exception";
  }
  if (STORY_RE.test(normalized)) {
    return "one_line_story";
  }
  if (NUMBER_RE.test(normalized)) {
    return "number";
  }
  return null;
}

function stripTrailingEmojiAndPunct(text: string): string {
  return text.replace(TRAILING_EMOJI_OR_PUNCT_RE, "").trim();
}

function collectReplyFindings(
  normalized: string,
  isReceptionist: boolean,
  isSlop: boolean,
  hasOpenDoorQuestion: boolean,
): ReplyLintFinding[] {
  const findings: ReplyLintFinding[] = [];
  if (isReceptionist) {
    findings.push({
      code: "RECEPTIONIST_REPLY",
      severity: "error",
      message: 'Receptionist reply ("Thanks!") closes the conversation door.',
      suggestion:
        'Keep the door open with a short question ("Why?", "What happened then?", "What are you building?").',
    });
  }
  if (isSlop) {
    findings.push({
      code: "GENERIC_SLOP",
      severity: "error",
      message: 'Generic reply ("great post, bro") could fit under any post and earns zero follows.',
      suggestion:
        "Use one of the 5 standalone scaffolds: a number, an exception, a specific question, a context joke, or a 1-line story.",
    });
  }
  if (ROBOT_ROCKET_END_RE.test(normalized) && countWords(normalized) >= 6) {
    findings.push({
      code: "ROBOT_ROCKET_CLICHE",
      severity: "warning",
      message: "Reply ends with a rocket emoji — reads like an AI bot paraphrasing the post.",
      suggestion: "Drop the rocket and say one plain, specific human sentence.",
    });
  }
  if (!isSlop && !isReceptionist && !hasOpenDoorQuestion && countWords(normalized) <= 2) {
    findings.push({
      code: "NOT_STANDALONE",
      severity: "warning",
      message: "Reply is too short to live alone without the parent post.",
      suggestion: "Write it like a tiny post with a borrowed audience, or ask a short question.",
    });
  }
  return findings;
}

export function lintReply(text: string): ReplyLintResult {
  const normalized = normalizeWhitespace(text);
  if (normalized.length === 0) {
    return {
      passed: false,
      isReceptionist: false,
      isSlop: false,
      hasOpenDoorQuestion: false,
      detectedScaffold: null,
      findings: [
        {
          code: "EMPTY_REPLY",
          severity: "error",
          message: "Reply is empty.",
          suggestion: "Add a number, exception, question, context joke, or 1-line story.",
        },
      ],
    };
  }

  const core = stripTrailingEmojiAndPunct(normalized);
  const isReceptionist = RECEPTIONIST_CORE_RE.test(core);
  const isSlop =
    !isReceptionist && (GENERIC_SLOP_CORE_RE.test(core) || EMOJI_ONLY_RE.test(normalized));
  const hasOpenDoorQuestion = normalized.includes("?");
  const findings = collectReplyFindings(normalized, isReceptionist, isSlop, hasOpenDoorQuestion);

  return {
    passed: findings.every((finding) => finding.severity !== "error"),
    isReceptionist,
    isSlop,
    hasOpenDoorQuestion,
    detectedScaffold: isSlop || isReceptionist ? null : detectReplyScaffold(normalized),
    findings,
  };
}
