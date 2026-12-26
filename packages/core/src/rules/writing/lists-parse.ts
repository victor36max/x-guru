import { splitNonEmptyLines } from "./shared.js";

const HASHTAG_RE = /(^|[\s(])#([A-Za-z][A-Za-z0-9_]*)\b/gu;
const LINE_SPLIT_RE = /\r?\n/u;
const MULTI_SPACE_RE = /[ \t]{2,}/gu;
const SPACE_BEFORE_PUNCT_RE = /\s+([.,!?;:])/gu;
const LIST_ITEM_PREFIX_RE = /^(?:(?:\d+[.)]|[-*•])\s+)(.+)$/u;

export function stripHashtags(text: string): {
  readonly cleaned: string;
  readonly hashtags: readonly string[];
} {
  const hashtags: string[] = [];
  const replaced = text.replaceAll(HASHTAG_RE, (_fullMatch, prefix: string, tag: string) => {
    hashtags.push(`#${tag}`);
    return prefix;
  });
  const cleaned = replaced
    .split(LINE_SPLIT_RE)
    .map((line) =>
      line.replaceAll(MULTI_SPACE_RE, " ").replaceAll(SPACE_BEFORE_PUNCT_RE, "$1").trimEnd(),
    )
    .join("\n")
    .trim();
  return { cleaned, hashtags };
}

export function parseListItems(body: string): string[] {
  const lines = splitNonEmptyLines(body);
  const explicitItems: string[] = [];
  for (const line of lines) {
    const match = LIST_ITEM_PREFIX_RE.exec(line);
    if (match !== null && match[1] !== undefined) {
      explicitItems.push(match[1].trim());
    }
  }
  if (explicitItems.length > 0) {
    return explicitItems;
  }
  if (lines.length >= 3) {
    const endIndex = (lines.at(-1) ?? "").includes("?") ? lines.length - 1 : lines.length;
    return lines.slice(1, endIndex);
  }
  return [];
}
