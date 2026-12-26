import { detectAiSlop } from "./ai-slop.js";
import { parseListItems, stripHashtags } from "./lists-parse.js";
import { countWords, normalizeWhitespace, splitNonEmptyLines } from "./shared.js";

export { parseListItems, stripHashtags } from "./lists-parse.js";

export type ListCheckKey =
  | "startsFromMess"
  | "actionableItems"
  | "concreteNumbersOrPrices"
  | "spiceCadence"
  | "halfSentenceWhy"
  | "deliberateOmission"
  | "singleLongPost"
  | "closingQuestion"
  | "noHashtags"
  | "humanVoicePreserved";

export interface ListCheckResult {
  readonly key: ListCheckKey;
  readonly ruleNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface BookmarkableListInput {
  readonly body: string;
  readonly deliberateOmission?: string;
  readonly spicyItemIndices?: readonly number[];
}

export interface BookmarkableListEvaluation {
  readonly passed: boolean;
  readonly score: number;
  readonly total: 10;
  readonly itemCount: number;
  readonly items: readonly string[];
  readonly spicyIndices: readonly number[];
  readonly maxSpiceGap: number;
  readonly hashtagsFound: readonly string[];
  readonly cleanedBody: string;
  readonly checks: readonly ListCheckResult[];
}

const THREAD_MARKER_RE = /\b\d+\s*\/\s*(?:\d+|x)\b|🧵|\b(?:a\s+thread|thread\s*:|mega-?thread)\b/iu;
const WHY_SPLIT_RE = /[.!?:;—–-]/u;
const WHY_CONNECTOR_RE = /\b(?:because|so\s+that|otherwise|beats)\b/iu;
const ABSTRACT_OPENER_RE =
  /^(?:let'?s\s+talk\s+about|some\s+thoughts\s+on|a\s+guide\s+to|here\s+are\s+some\s+thoughts|today\s+we(?:'ll|\s+will)\s+discuss)\b/iu;
const MESS_OPENER_RE =
  /\b(?:no\s+sleep|tired|broke|mess|failed|wrong|shitty|regret|mistake|newborn|chaos|overwhelmed|wasted|burned|learned\s+after|after\s+\d+|spent\s+\$?\d+|had\s+a)\b|\d+/iu;
const ACTION_START_RE =
  /^(?:don'?t|do\s+not|stop|buy|get|keep|put|use|skip|cut|ask|take|swap|set|write|read|pay|check|call|send|leave|build|cook|walk|sleep|eat|drink|avoid|cancel|track|measure|test|replace|pick|give|show|bring|pack|carry|turn|switch|run|start|finish|make|hire|fire|never|always\s+(?:keep|bring|carry|check|ask|pay|put))\b/iu;
const PURE_THOUGHT_RE =
  /^(?:remember\s+that|mindset\s+is|be\s+grateful|stay\s+humble|believe\s+in|success\s+is|life\s+is|love\s+is|happiness\s+is|think\s+about\s+how)\b/iu;
const NUMBER_PRICE_SIZE_RE =
  /(?:\$|€|£)\s?\d+(?:[.,]\d+)?[kKmM]?|\b\d+(?:[.,]\d+)?(?:\s?(?:%|k|m|x|years?|months?|weeks?|days?|hours?|mins?|minutes?|seconds?|dollars?|bucks|miles|km|lb|lbs|kg|oz|inch|inches|ft|cm|mm|sizes?))\b|\b(?:biggest|smallest|half|third|quarter|double|triple|one|two|three|four|five|ten|twenty)\b/iu;
const SPICY_ITEM_RE =
  /\b(?:don'?t\s+buy|never\s+buy|stop\s+buying|throw\s+away|waste\s+of\s+money|scam|overrated|shitty|stupid|terrible|worst|nobody\s+needs|skip\s+the|lie|wrong|no\s+crib|zombie|refuse|illegal|ban)\b/iu;
const LAZY_CLOSER_RE =
  /^(?:thoughts\??|agree\??|disagree\??|what\s+do\s+you\s+think\??|let\s+me\s+know(?:\s+(?:below|in\s+the\s+comments))?\.?!?|comment\s+below\.?!?|drop\s+a\s+comment\.?!?)$/iu;

function hasHalfSentenceWhy(item: string): boolean {
  const parts = item
    .split(WHY_SPLIT_RE)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length >= 2) {
    const whyWords = countWords(parts.at(-1) ?? "");
    return whyWords >= 3 && whyWords <= 22;
  }
  return WHY_CONNECTOR_RE.test(item);
}

function computeSpiceCadence(
  items: readonly string[],
  explicitIndices: readonly number[] | undefined,
): { readonly spicyIndices: readonly number[]; readonly maxSpiceGap: number } {
  const spicySet = new Set<number>();
  for (const idx of explicitIndices ?? []) {
    if (idx >= 0 && idx < items.length) {
      spicySet.add(idx);
    }
  }
  for (let index = 0; index < items.length; index += 1) {
    if (SPICY_ITEM_RE.test(items[index] ?? "")) {
      spicySet.add(index);
    }
  }
  const spicyIndices = [...spicySet].toSorted((left, right) => left - right);
  if (spicyIndices.length === 0) {
    return { spicyIndices, maxSpiceGap: items.length };
  }
  let previous = -1;
  let maxSpiceGap = 0;
  for (const spicyIndex of spicyIndices) {
    maxSpiceGap = Math.max(maxSpiceGap, spicyIndex - previous - 1);
    previous = spicyIndex;
  }
  return { spicyIndices, maxSpiceGap: Math.max(maxSpiceGap, items.length - 1 - previous) };
}

function check(
  key: ListCheckKey,
  ruleNumber: ListCheckResult["ruleNumber"],
  label: string,
  passed: boolean,
  detail: string,
): ListCheckResult {
  return { key, ruleNumber, label, passed, detail };
}

function buildContentChecks(firstLine: string, items: readonly string[]): ListCheckResult[] {
  const n = items.length;
  const mess =
    firstLine.length > 0 && !ABSTRACT_OPENER_RE.test(firstLine) && MESS_OPENER_RE.test(firstLine);
  const actions = items.filter(
    (item) => !PURE_THOUGHT_RE.test(item) && ACTION_START_RE.test(item),
  ).length;
  const figures = items.filter((item) => NUMBER_PRICE_SIZE_RE.test(item)).length;
  return [
    check(
      "startsFromMess",
      1,
      "Start from a mess you were in",
      mess,
      mess ? "Opens from a concrete lived situation." : "Replace lecture openers with a real mess.",
    ),
    check(
      "actionableItems",
      2,
      "One item, one concrete weekly action",
      n >= 3 && actions / n >= 0.7,
      `${String(actions)}/${String(n)} items read as concrete weekly actions.`,
    ),
    check(
      "concreteNumbersOrPrices",
      3,
      "Put a price, number, or size on it",
      n > 0 && figures >= Math.max(1, Math.ceil(n * 0.4)),
      `${String(figures)}/${String(n)} items include concrete numbers, prices, or sizes.`,
    ),
  ];
}

function buildCadenceAndOmissionChecks(
  items: readonly string[],
  spicyIndices: readonly number[],
  maxSpiceGap: number,
  deliberateOmission: string | undefined,
): ListCheckResult[] {
  const n = items.length;
  const whys = items.filter((item) => hasHalfSentenceWhy(item)).length;
  const hasOmission =
    deliberateOmission !== undefined && normalizeWhitespace(deliberateOmission).length >= 3;
  return [
    check(
      "spiceCadence",
      4,
      "Something spicy every 3–4 items",
      n > 0 && spicyIndices.length > 0 && maxSpiceGap <= 4,
      spicyIndices.length > 0
        ? `${String(spicyIndices.length)} spicy item(s); max gap is ${String(maxSpiceGap)}.`
        : "Add a spicy take every 3–4 items.",
    ),
    check(
      "halfSentenceWhy",
      5,
      "Say why in half a sentence",
      n > 0 && whys / n >= 0.5,
      `${String(whys)}/${String(n)} items include a half-sentence why.`,
    ),
    check(
      "deliberateOmission",
      6,
      "Leave one obvious thing out",
      hasOmission,
      hasOmission
        ? "Deliberate omission recorded to seed V2."
        : "Record one obvious omission to invite replies.",
    ),
  ];
}

function hasNaturalHumanVoice(rawBody: string): boolean {
  if (rawBody.length === 0) {
    return false;
  }
  const slop = detectAiSlop(rawBody);
  return (
    !slop.isSlop &&
    !slop.findings.some(
      (finding) => finding.code === "SLOP_PHRASE" || finding.code === "CONTRAST_TEMPLATE",
    )
  );
}

function buildFormatChecks(
  rawBody: string,
  lastLine: string,
  hashtagsFound: readonly string[],
): ListCheckResult[] {
  const singlePost = rawBody.length > 0 && !THREAD_MARKER_RE.test(rawBody);
  const closingQ =
    lastLine.includes("?") && !LAZY_CLOSER_RE.test(lastLine) && countWords(lastLine) >= 3;
  const noTags = hashtagsFound.length === 0;
  const humanVoice = hasNaturalHumanVoice(rawBody);
  return [
    check(
      "singleLongPost",
      7,
      "One long post instead of a thread",
      singlePost,
      singlePost
        ? "Single long post (no thread split)."
        : "Publish as one long post, not a thread.",
    ),
    check(
      "closingQuestion",
      8,
      "Effortless specific closing question",
      closingQ,
      closingQ
        ? "Ends with a specific closing question."
        : 'Replace lazy "Thoughts?" with a specific question.',
    ),
    check(
      "noHashtags",
      9,
      "No hashtags",
      noTags,
      noTags
        ? "Zero hashtags."
        : `Stripped ${String(hashtagsFound.length)} hashtag(s) in cleanedBody.`,
    ),
    check(
      "humanVoicePreserved",
      10,
      "Write the way you talk (plain human text)",
      humanVoice,
      humanVoice
        ? "Natural human text voice preserved."
        : "Remove AI-slop phrasing; write plainly.",
    ),
  ];
}

export function evaluateBookmarkableList(input: BookmarkableListInput): BookmarkableListEvaluation {
  const rawBody = input.body.trim();
  const { cleaned: cleanedBody, hashtags: hashtagsFound } = stripHashtags(rawBody);
  const lines = splitNonEmptyLines(cleanedBody);
  const items = parseListItems(cleanedBody);
  const { spicyIndices, maxSpiceGap } = computeSpiceCadence(items, input.spicyItemIndices);

  const checks: readonly ListCheckResult[] = [
    ...buildContentChecks(lines[0] ?? "", items),
    ...buildCadenceAndOmissionChecks(items, spicyIndices, maxSpiceGap, input.deliberateOmission),
    ...buildFormatChecks(rawBody, lines.at(-1) ?? "", hashtagsFound),
  ];
  const score = checks.filter((item) => item.passed).length;
  const checksByKey = new Map(checks.map((item) => [item.key, item]));
  const noHashtagsPassed = checksByKey.get("noHashtags")?.passed === true;
  const singleLongPostPassed = checksByKey.get("singleLongPost")?.passed === true;

  return {
    passed: score >= 8 && noHashtagsPassed && singleLongPostPassed,
    score,
    total: 10,
    itemCount: items.length,
    items,
    spicyIndices,
    maxSpiceGap,
    hashtagsFound,
    cleanedBody,
    checks,
  };
}
