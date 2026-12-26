import { detectAiSlop } from "../rules/writing/ai-slop.js";
import type { ByokAdapter } from "./byok.js";
import type {
  BilingualCleanOptions,
  BilingualCleanResult,
  ByokProviderId,
  WordDiffSegment,
} from "./types.js";

const NON_ASCII_SEGMENT_RE = /[^\u0020-\u007E\r\n\t]+/gu;
const HASHTAG_RE = /(?:^|\s)#[a-zA-Z0-9_]+/gu;
const EM_DASH_RE = /\s*—\s*/gu;
const ROCKET_TAIL_RE = /\s*🚀+\s*$/gu;
const DECORATIVE_EMOJI_BULLET_RE = /(?:✅|🔹|👉|🚀|💡|✨)\s*/gu;

const CORPORATE_SLOP_REWRITES: readonly {
  readonly pattern: RegExp;
  readonly replacement: string;
}[] = [
  { pattern: /\bin\s+today'?s\s+fast-?paced\s+world,?\s*/giu, replacement: "" },
  { pattern: /\bit\s+is\s+crucial\s+to\s+note\s+that\s+/giu, replacement: "" },
  { pattern: /\bcrucial\s+to\s+note\s+that\s+/giu, replacement: "" },
  { pattern: /\blet'?s\s+dive\s+(?:in|into)\s*/giu, replacement: "" },
  { pattern: /\bbuckle\s+up[.!]?\s*/giu, replacement: "" },
  { pattern: /\bdelv(?:e|ing)\s+into\b/giu, replacement: "look at" },
  { pattern: /\bgame-?changer\b/giu, replacement: "big shift" },
  { pattern: /\bparadigm\s+shift\b/giu, replacement: "real change" },
  {
    pattern: /\bunlock\s+your\s+(?:potential|power|growth|secret)\b/giu,
    replacement: "get better results",
  },
  { pattern: /\belevate\s+your\b/giu, replacement: "improve your" },
  { pattern: /\bnavigate\s+the\s+complexities\s+of\b/giu, replacement: "deal with" },
  { pattern: /\b(?:furthermore|moreover),?\s+/giu, replacement: "Also, " },
  { pattern: /\bin\s+conclusion,?\s+/giu, replacement: "Bottom line: " },
  { pattern: /\btestament\s+to\b/giu, replacement: "proof of" },
  { pattern: /\bresonates?\s+deeply\b/giu, replacement: "hits home" },
];

const HUMAN_VOICE_MARKERS: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  {
    label: 'natural opener ("look," / "so anyway")',
    pattern: /\b(?:look,|so anyway|honestly,)\b/iu,
  },
  { label: "concrete numbers/prices", pattern: /(?:\$\d|\b\d+(?:\.\d+)?%|\b\d{2,}\b)/u },
  {
    label: "blunt conversational language",
    pattern: /\b(?:shitty|stupid|broken|weird|honestly|hate)\b/iu,
  },
  { label: "direct second-person ('you'/'your')", pattern: /\b(?:you|your|you're)\b/iu },
];

export const BILINGUAL_HUMAN_SYSTEM_PROMPT = [
  "You sharpen rough notes or bilingual text into plain, concrete, blunt human English for X.",
  "Hard rules:",
  "1. Never add corporate AI clichés (no 'delve', 'game-changer', 'tapestry', 'in today's fast-paced world', 'let's dive in', 'it's not just X — it's Y').",
  "2. Zero hashtags, zero rocket emojis, zero emoji bullet spam, avoid em-dash chains.",
  "3. Keep concrete numbers, prices, specific life details, mild bluntness, and natural human cadence ('look,', 'so anyway', short sentences).",
  "4. Text-only human editing: improve clarity without homogenizing the writer's voice.",
  "5. Return ONLY the sharpened plain English text with no preamble.",
].join("\n");

function resolveSourceLanguage(raw: string | undefined): string {
  const trimmed = raw?.trim();
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : "auto";
}

function tokenizeForDiff(text: string): string[] {
  const trimmed = text.trim();
  return trimmed.length === 0 ? [] : trimmed.split(/\s+/u).filter((token) => token.length > 0);
}

function buildLcsTable(a: readonly string[], b: readonly string[]): number[][] {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (row === undefined || nextRow === undefined) {
      continue;
    }
    for (let j = b.length - 1; j >= 0; j -= 1) {
      row[j] =
        a[i] === b[j] ? (nextRow[j + 1] ?? 0) + 1 : Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  return dp;
}

function mergeDiffSegments(rawSegments: readonly WordDiffSegment[]): readonly WordDiffSegment[] {
  const merged: WordDiffSegment[] = [];
  for (const seg of rawSegments) {
    const prev = merged.at(-1);
    if (prev !== undefined && prev.kind === seg.kind) {
      merged[merged.length - 1] = { kind: prev.kind, text: `${prev.text} ${seg.text}` };
    } else {
      merged.push(seg);
    }
  }
  return merged;
}

/**
 * Pure deterministic word-level LCS diff between original rough text and sharpened plain English.
 */
export function computeWordDiff(original: string, cleaned: string): readonly WordDiffSegment[] {
  const a = tokenizeForDiff(original);
  const b = tokenizeForDiff(cleaned);
  const dp = buildLcsTable(a, b);
  const rawSegments: WordDiffSegment[] = [];
  let i = 0;
  let j = 0;

  while (i < a.length && j < b.length) {
    const wordA = a[i];
    const wordB = b[j];
    if (wordA !== undefined && wordA === wordB) {
      rawSegments.push({ kind: "equal", text: wordA });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      if (wordA !== undefined) {
        rawSegments.push({ kind: "removed", text: wordA });
      }
      i += 1;
    } else {
      if (wordB !== undefined) {
        rawSegments.push({ kind: "added", text: wordB });
      }
      j += 1;
    }
  }
  for (; i < a.length; i += 1) {
    const wordA = a[i];
    if (wordA !== undefined) {
      rawSegments.push({ kind: "removed", text: wordA });
    }
  }
  for (; j < b.length; j += 1) {
    const wordB = b[j];
    if (wordB !== undefined) {
      rawSegments.push({ kind: "added", text: wordB });
    }
  }
  return mergeDiffSegments(rawSegments);
}

function collectUntranslatedSegments(text: string): readonly string[] {
  const matches = text.match(NON_ASCII_SEGMENT_RE) ?? [];
  return matches
    .map((segment) => segment.trim())
    .filter((trimmed) => trimmed.length > 0 && !/^[—–‘’“”…•·]+$/u.test(trimmed));
}

function collectPreservedMarkers(text: string): readonly string[] {
  return HUMAN_VOICE_MARKERS.filter((m) => m.pattern.test(text)).map((m) => m.label);
}

function polishLineGrammar(line: string): string {
  const trimmed = line.replaceAll(/[ \t]{2,}/gu, " ").trim();
  if (trimmed.length === 0) {
    return "";
  }
  const fixedPronoun = trimmed.replaceAll(/\bi\b/gu, "I").replaceAll(/\bi'([a-z]+)\b/gu, "I'$1");
  return fixedPronoun.replace(/^[a-z]/u, (char) => char.toUpperCase());
}

function normalizeRoughCopy(rawText: string, stripHashtags: boolean): string {
  let working = rawText.replaceAll("\r\n", "\n");
  for (const rule of CORPORATE_SLOP_REWRITES) {
    working = working.replaceAll(rule.pattern, rule.replacement);
  }
  working = working
    .replaceAll(ROCKET_TAIL_RE, "")
    .replaceAll(DECORATIVE_EMOJI_BULLET_RE, "- ")
    .replaceAll(EM_DASH_RE, ". ");
  if (stripHashtags) {
    working = working.replaceAll(HASHTAG_RE, "");
  }
  return working
    .split("\n")
    .map((line) => polishLineGrammar(line))
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
}

export function cleanRoughNoteToPlainEnglish(
  rawText: string,
  options: BilingualCleanOptions = {},
): BilingualCleanResult {
  const sourceLanguage = resolveSourceLanguage(options.sourceLanguage);
  const cleanedText = normalizeRoughCopy(rawText, options.stripHashtags !== false);
  const untranslatedSegments = collectUntranslatedSegments(cleanedText);
  const detectedNonAscii = untranslatedSegments.length > 0;
  const wordDiff = computeWordDiff(rawText, cleanedText);
  const slopAudit = detectAiSlop(cleanedText);
  const notes: string[] = [];
  if (detectedNonAscii) {
    notes.push(
      `Detected ${String(untranslatedSegments.length)} non-ASCII/bilingual segment(s). Translate or enable BYOK.`,
    );
  }
  if (slopAudit.score > 0) {
    notes.push("Remaining AI-slop markers flagged — rewrite those lines in your own blunt words.");
  }
  if (notes.length === 0) {
    notes.push("Clean plain human English — read it aloud once before shipping.");
  }
  return {
    rawText,
    cleanedText,
    sourceLanguage,
    detectedNonAscii,
    untranslatedSegments,
    wordDiff,
    changesCount: wordDiff.filter((seg) => seg.kind !== "equal").length,
    slopAudit,
    preservedHumanMarkers: collectPreservedMarkers(cleanedText),
    mode: "deterministic_offline",
    notes,
  };
}

export interface CleanBilingualWithByokInput extends BilingualCleanOptions {
  readonly rawText: string;
  readonly provider?: ByokProviderId;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly apiKey?: string;
}

function finalizeByokCleanResult(
  input: CleanBilingualWithByokInput,
  content: string,
  provider: ByokProviderId,
  model: string,
): BilingualCleanResult {
  const sanitized = cleanRoughNoteToPlainEnglish(content, {
    sourceLanguage: "en",
    stripHashtags: input.stripHashtags,
  });
  const wordDiff = computeWordDiff(input.rawText, sanitized.cleanedText);
  return {
    rawText: input.rawText,
    cleanedText: sanitized.cleanedText,
    sourceLanguage: resolveSourceLanguage(input.sourceLanguage),
    detectedNonAscii: collectUntranslatedSegments(input.rawText).length > 0,
    untranslatedSegments: sanitized.untranslatedSegments,
    wordDiff,
    changesCount: wordDiff.filter((seg) => seg.kind !== "equal").length,
    slopAudit: sanitized.slopAudit,
    preservedHumanMarkers: sanitized.preservedHumanMarkers,
    mode: "byok_llm",
    notes: [`Sharpened via ${provider} (${model}) and verified against AI-slop rules.`],
  };
}

/**
 * Sharpens rough or bilingual text with optional BYOK LLM, falling back cleanly to deterministic offline mode
 * when BYOK is unconfigured or unavailable. Always runs anti-slop audit & computes word-level diff.
 */
export async function cleanBilingualText(
  input: CleanBilingualWithByokInput,
  adapter?: ByokAdapter,
): Promise<BilingualCleanResult> {
  const baseline = cleanRoughNoteToPlainEnglish(input.rawText, input);
  if (adapter === undefined || input.provider === undefined) {
    return baseline;
  }
  const response = await adapter.complete({
    provider: input.provider,
    model: input.model,
    baseUrl: input.baseUrl,
    apiKey: input.apiKey,
    temperature: 0.3,
    messages: [
      { role: "system", content: BILINGUAL_HUMAN_SYSTEM_PROMPT },
      {
        role: "user",
        content: `Source language hint: ${resolveSourceLanguage(input.sourceLanguage)}\n\nRough/bilingual text:\n${input.rawText}`,
      },
    ],
  });
  if (!response.ok) {
    return {
      ...baseline,
      notes: [
        ...baseline.notes,
        `BYOK fallback (${response.error}): returned deterministic offline word diff.`,
      ],
    };
  }
  return finalizeByokCleanResult(input, response.content, response.provider, response.model);
}
