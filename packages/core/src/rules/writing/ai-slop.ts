import { tokenizeWords } from "./shared.js";

export interface AiSlopFinding {
  readonly code:
    | "SLOP_PHRASE"
    | "CONTRAST_TEMPLATE"
    | "ROBOT_ROCKET_EMOJI"
    | "EXCESS_EM_DASH"
    | "EMOJI_BULLET_SPAM"
    | "PARAPHRASE_ECHO";
  readonly match: string;
  readonly weight: number;
  readonly message: string;
}

export interface AiSlopDetectionOptions {
  readonly parentPostText?: string;
}

export interface AiSlopDetectionResult {
  readonly isSlop: boolean;
  readonly severity: "clean" | "suspect" | "slop";
  readonly score: number;
  readonly findings: readonly AiSlopFinding[];
}

const AI_SLOP_PHRASES: readonly { readonly pattern: RegExp; readonly weight: number }[] = [
  { pattern: /\bdelv(?:e|ing|ed)\b/iu, weight: 30 },
  { pattern: /\btapestry\b/iu, weight: 30 },
  { pattern: /\btestament\s+to\b/iu, weight: 25 },
  { pattern: /\bin\s+today'?s\s+fast-?paced\b/iu, weight: 35 },
  { pattern: /\bgame-?changer\b/iu, weight: 25 },
  { pattern: /\bunlock\s+(?:your|the)\s+(?:potential|power|growth|secret)\b/iu, weight: 30 },
  { pattern: /\belevate\s+your\b/iu, weight: 25 },
  { pattern: /\blet'?s\s+dive\s+(?:in|into)\b/iu, weight: 25 },
  { pattern: /\bbuckle\s+up\b/iu, weight: 20 },
  { pattern: /\bnavigate\s+the\s+complexities\b/iu, weight: 35 },
  { pattern: /\bparadigm\s+shift\b/iu, weight: 25 },
  { pattern: /\bunderscor(?:e|es|ing)\b/iu, weight: 20 },
  { pattern: /\bcrucial\s+to\s+note\b/iu, weight: 25 },
  { pattern: /\bresonates?\s+deeply\b/iu, weight: 25 },
  { pattern: /\bin\s+a\s+world\s+where\b/iu, weight: 25 },
  { pattern: /\b(?:furthermore|moreover|in\s+conclusion)\b/iu, weight: 20 },
];

const AI_CONTRAST_TEMPLATE_RE =
  /\b(?:it'?s|this\s+is|that'?s)\s+not\s+just\s+[^,.!?]{2,40}[,—–-]\s*it'?s\b/iu;
const ROCKET_END_RE = /🚀\s*$/u;
const EM_DASH_RE = /—/gu;
const EMOJI_BULLET_RE = /(?:✅|🔹|👉|🚀|💡|✨)/gu;

const STOP_WORDS: ReadonlySet<string> = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "your",
  "have",
  "what",
  "when",
  "about",
  "they",
  "them",
  "you",
  "are",
  "was",
  "were",
  "will",
  "just",
  "into",
  "more",
  "than",
]);

function computeContentOverlap(replyText: string, parentText: string): number {
  const replyTokens = new Set(
    tokenizeWords(replyText.toLowerCase()).filter(
      (word) => word.length >= 4 && !STOP_WORDS.has(word),
    ),
  );
  const parentTokens = new Set(
    tokenizeWords(parentText.toLowerCase()).filter(
      (word) => word.length >= 4 && !STOP_WORDS.has(word),
    ),
  );
  if (replyTokens.size < 4 || parentTokens.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const token of replyTokens) {
    if (parentTokens.has(token)) {
      shared += 1;
    }
  }
  return shared / replyTokens.size;
}

function checkParaphraseEcho(
  trimmed: string,
  parentPostText: string | undefined,
): AiSlopFinding | null {
  if (parentPostText === undefined || parentPostText.trim().length === 0) {
    return null;
  }
  const overlap = computeContentOverlap(trimmed, parentPostText);
  if (overlap < 0.65) {
    return null;
  }
  return {
    code: "PARAPHRASE_ECHO",
    match: `${String(Math.round(overlap * 100))}% overlap`,
    weight: 35,
    message:
      "Repeats the original post in nicer words (Ch 16 robot reply smell). Add your own lived angle instead.",
  };
}

function collectStyleSlopFindings(trimmed: string): AiSlopFinding[] {
  const findings: AiSlopFinding[] = [];
  const contrastMatch = AI_CONTRAST_TEMPLATE_RE.exec(trimmed);
  if (contrastMatch !== null) {
    findings.push({
      code: "CONTRAST_TEMPLATE",
      match: contrastMatch[0],
      weight: 30,
      message: "Stock AI contrast cadence (\"It's not just X — it's Y\"). Rewrite plainly.",
    });
  }
  if (ROCKET_END_RE.test(trimmed)) {
    findings.push({
      code: "ROBOT_ROCKET_EMOJI",
      match: "🚀",
      weight: 25,
      message: "Ends with a rocket emoji — classic bot-reply tell (Ch 16).",
    });
  }
  const emDashes = trimmed.match(EM_DASH_RE) ?? [];
  if (emDashes.length >= 3) {
    findings.push({
      code: "EXCESS_EM_DASH",
      match: "—",
      weight: 20,
      message: `Contains ${String(emDashes.length)} em-dashes — typical LLM rhythm. Use short periods instead.`,
    });
  }
  const emojiBullets = trimmed.match(EMOJI_BULLET_RE) ?? [];
  if (emojiBullets.length >= 3) {
    findings.push({
      code: "EMOJI_BULLET_SPAM",
      match: emojiBullets.join(" "),
      weight: 25,
      message: "Repeated decorative emoji bullets read like generated social copy.",
    });
  }
  return findings;
}

export function detectAiSlop(
  text: string,
  options: AiSlopDetectionOptions = {},
): AiSlopDetectionResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { isSlop: false, severity: "clean", score: 0, findings: [] };
  }

  const phraseFindings: AiSlopFinding[] = [];
  for (const spec of AI_SLOP_PHRASES) {
    const match = spec.pattern.exec(trimmed);
    if (match !== null) {
      phraseFindings.push({
        code: "SLOP_PHRASE",
        match: match[0],
        weight: spec.weight,
        message: `AI-slop phrase "${match[0]}" makes human writing sound synthetic.`,
      });
    }
  }

  const echoFinding = checkParaphraseEcho(trimmed, options.parentPostText);
  const findings = [
    ...phraseFindings,
    ...collectStyleSlopFindings(trimmed),
    ...(echoFinding === null ? [] : [echoFinding]),
  ];
  const score = Math.min(
    100,
    findings.reduce((sum, finding) => sum + finding.weight, 0),
  );
  const severity: "clean" | "suspect" | "slop" =
    score >= 45 ? "slop" : score >= 20 ? "suspect" : "clean";

  return { isSlop: severity === "slop", severity, score, findings };
}
