const WHITESPACE_RE = /\s+/gu;
const WORD_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/gu;
const LINE_SPLIT_RE = /\r?\n/u;

export function normalizeWhitespace(text: string): string {
  return text.trim().replaceAll(WHITESPACE_RE, " ");
}

export function splitNonEmptyLines(text: string): string[] {
  return text
    .split(LINE_SPLIT_RE)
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
