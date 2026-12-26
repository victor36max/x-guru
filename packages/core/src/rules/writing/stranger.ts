import { countWords, getFirstLine } from "./shared.js";
import {
  lintInsiderOpeners,
  type InsiderLintFinding,
  type InsiderLintOptions,
  type InsiderOpenerLintResult,
} from "./stranger-lint.js";

export type StrangerGrade = "S" | "F";

export interface StrangerClassification {
  readonly grade: StrangerGrade;
  readonly score: number;
  readonly firstLine: string;
  readonly insiderSignals: readonly string[];
  readonly strangerSignals: readonly string[];
  readonly lint: InsiderOpenerLintResult;
}

export interface StrangerAuditSummary {
  readonly total: number;
  readonly strangerCount: number;
  readonly friendCount: number;
  readonly strangerRatio: number;
  readonly results: readonly StrangerClassification[];
}

const CONCRETE_NUMBER_RE =
  /(?:\$|€|£)?\d+(?:[.,]\d+)?(?:\s?(?:k|m|b|%|\+|years?|months?|days?|hours?|mins?|minutes?|weeks?|kids?|countries|miles))?/iu;
const SECOND_PERSON_RE = /\b(?:you|your|you're|you've|yourself)\b/iu;
const CONCRETE_HUMAN_RE =
  /\b(?:wife|husband|kids?|daughter|son|child|children|mother|father|mom|dad|baby|babies|nurse|driver|student|founder|boss|client|customer|neighbor|friend|stranger|doctor|teacher|house|car|coffee|phone|rent|salary|price|sleep|job|school)\b/iu;

function scoreInsiderSignals(findings: readonly InsiderLintFinding[]): {
  readonly signals: readonly string[];
  readonly delta: number;
} {
  const signals: string[] = [];
  let delta = 0;
  for (const finding of findings) {
    switch (finding.code) {
      case "EMPTY_POST": {
        signals.push("Post is empty");
        delta -= 3;
        break;
      }
      case "INSIDER_OPENER": {
        signals.push(`Insider opener: "${finding.match}"`);
        delta -= 3;
        break;
      }
      case "ASSUMED_CONTEXT": {
        signals.push(`Assumed context: "${finding.match}"`);
        delta -= 2;
        break;
      }
      case "UNDEFINED_ACRONYM": {
        signals.push(`Undefined acronym: ${finding.match}`);
        delta -= 1;
        break;
      }
    }
  }
  return { signals, delta };
}

function scoreStrangerSignals(
  text: string,
  firstLine: string,
): {
  readonly signals: readonly string[];
  readonly delta: number;
} {
  const signals: string[] = [];
  let delta = 0;
  if (CONCRETE_NUMBER_RE.test(text)) {
    signals.push("Includes concrete number, price, or timeframe");
    delta += 2;
  }
  if (SECOND_PERSON_RE.test(text)) {
    signals.push("Speaks directly to the reader (you/your)");
    delta += 1;
  }
  if (CONCRETE_HUMAN_RE.test(text)) {
    signals.push("Uses concrete everyday human nouns");
    delta += 1;
  }
  const firstLineWords = countWords(firstLine);
  if (firstLineWords >= 3 && firstLineWords <= 22) {
    signals.push("Concise, scannable opening line");
    delta += 1;
  }
  return { signals, delta };
}

export function classifyStrangerPost(
  text: string,
  options: InsiderLintOptions = {},
): StrangerClassification {
  const lint = lintInsiderOpeners(text, options);
  const firstLine = getFirstLine(text);
  const insider = scoreInsiderSignals(lint.findings);
  const stranger = scoreStrangerSignals(text, firstLine);
  const score = insider.delta + stranger.delta;

  const hasHardInsiderOpener = lint.findings.some(
    (item) => item.code === "INSIDER_OPENER" || item.code === "EMPTY_POST",
  );
  const grade: StrangerGrade =
    !hasHardInsiderOpener && lint.undefinedAcronyms.length < 2 && score >= 2 ? "S" : "F";

  return {
    grade,
    score,
    firstLine,
    insiderSignals: insider.signals,
    strangerSignals: stranger.signals,
    lint,
  };
}

export function auditStrangerPosts(
  posts: readonly string[],
  options: InsiderLintOptions = {},
): StrangerAuditSummary {
  const results = posts.map((post) => classifyStrangerPost(post, options));
  const strangerCount = results.filter((item) => item.grade === "S").length;
  const friendCount = results.length - strangerCount;
  const strangerRatio = results.length === 0 ? 0 : strangerCount / results.length;

  return { total: results.length, strangerCount, friendCount, strangerRatio, results };
}
