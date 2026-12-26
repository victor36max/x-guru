const WHITESPACE_RE = /\s+/gu;
const WORD_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/gu;
const LINE_SPLIT_RE = /\r?\n/u;
const MULTI_SPACE_RE = /[ \t]{2,}/gu;
const SPACE_BEFORE_PUNCT_RE = /\s+([.,!?;:])/gu;
const BLANK_PLACEHOLDER_RE = /___/gu;

export const COMMON_STOP_WORDS: ReadonlySet<string> = new Set([
  "a",
  "about",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "do",
  "for",
  "from",
  "have",
  "if",
  "in",
  "into",
  "is",
  "it",
  "just",
  "like",
  "me",
  "more",
  "my",
  "no",
  "of",
  "on",
  "or",
  "so",
  "than",
  "that",
  "the",
  "them",
  "they",
  "this",
  "to",
  "up",
  "was",
  "we",
  "were",
  "what",
  "when",
  "will",
  "with",
  "you",
  "your",
]);

export function normalizeWhitespace(text: string): string {
  return text.trim().replaceAll(WHITESPACE_RE, " ");
}

export function splitRawLines(text: string): string[] {
  return text.split(LINE_SPLIT_RE);
}

export function cleanLineSpacing(line: string): string {
  return line.replaceAll(MULTI_SPACE_RE, " ").replaceAll(SPACE_BEFORE_PUNCT_RE, "$1");
}

export function splitNonEmptyLines(text: string): string[] {
  return splitRawLines(text)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function getFirstLine(text: string): string {
  const lines = splitNonEmptyLines(text);
  return lines[0] ?? "";
}

export function tokenizeWords(text: string): string[] {
  const matches = text.match(WORD_RE);
  return matches ?? [];
}

export function countWords(text: string): number {
  return tokenizeWords(text).length;
}

export function fillBlanks(template: string, values: readonly string[]): string {
  let slotIndex = 0;
  return template.replaceAll(BLANK_PLACEHOLDER_RE, () => {
    const raw = values[slotIndex];
    slotIndex += 1;
    const cleaned = raw === undefined ? "" : raw.trim();
    return cleaned.length > 0 ? cleaned : "___";
  });
}
