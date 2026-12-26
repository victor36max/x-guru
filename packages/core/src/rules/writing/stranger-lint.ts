import { getFirstLine } from "./shared.js";

export type InsiderLintCode =
  | "INSIDER_OPENER"
  | "UNDEFINED_ACRONYM"
  | "ASSUMED_CONTEXT"
  | "EMPTY_POST";

export interface InsiderLintFinding {
  readonly code: InsiderLintCode;
  readonly severity: "error" | "warning";
  readonly match: string;
  readonly message: string;
  readonly suggestion: string;
}

export interface InsiderOpenerLintResult {
  readonly hasIssues: boolean;
  readonly findings: readonly InsiderLintFinding[];
  readonly undefinedAcronyms: readonly string[];
}

export interface InsiderLintOptions {
  readonly knownAcronyms?: readonly string[];
}

interface PatternSpec {
  readonly pattern: RegExp;
  readonly code: InsiderLintCode;
  readonly severity: "error" | "warning";
  readonly message: string;
  readonly suggestion: string;
}

const INSIDER_OPENER_PATTERNS: readonly PatternSpec[] = [
  {
    pattern:
      /^(?:i'?m\s+|we'?re\s+|so\s+|super\s+|very\s+)?(?:excited|thrilled|proud|happy|delighted|pleased|stoked)\s+to\s+(?:share|announce|reveal|launch)/iu,
    code: "INSIDER_OPENER",
    severity: "error",
    message: 'Insider opener ("Excited to share / announce") assumes readers already know you.',
    suggestion: "Lead with the concrete fact, number, or reader problem instead of your feelings.",
  },
  {
    pattern: /^(?:big|huge|exciting|major)\s+(?:news|announcement|update)\b/iu,
    code: "INSIDER_OPENER",
    severity: "error",
    message: 'Insider opener ("Big news") reads like an overheard bus conversation to strangers.',
    suggestion: "State the concrete news or outcome directly in line 1.",
  },
  {
    pattern: /^(?:some\s+|quick\s+|my\s+)?thoughts\s+on\s+(?:today'?s|this|the|our)\b/iu,
    code: "INSIDER_OPENER",
    severity: "error",
    message: 'Insider opener ("Thoughts on...") buries the point and signals low stakes.',
    suggestion: "Open with your sharpest claim, number, or concrete observation.",
  },
  {
    pattern: /^we(?:'ve|\s+have)?\s+just\s+(?:closed|shipped|launched|released|raised|signed)\b/iu,
    code: "INSIDER_OPENER",
    severity: "error",
    message:
      'Company-centric opener ("We just closed/shipped") requires already knowing your team.',
    suggestion: "Frame the concrete milestone or the human reaction a stranger can picture.",
  },
];

const ASSUMED_CONTEXT_PATTERNS: readonly PatternSpec[] = [
  {
    pattern:
      /\b(?:as\s+i\s+mentioned|per\s+my\s+last|follow(?:-|\s)?up\s+(?:from|to)\s+yesterday|as\s+promised\s+(?:earlier|yesterday)|today'?s\s+announcement|our\s+latest\s+release|shoutout\s+to\s+the\s+team)\b/iu,
    code: "ASSUMED_CONTEXT",
    severity: "warning",
    message:
      "Assumes prior context that a cold stranger holding a phone and sandwich does not have.",
    suggestion:
      "Make the post standalone so a first-time reader gets the full picture in 2 seconds.",
  },
];

const ACRONYM_TOKEN_RE = /\b[A-Z]{3,6}\b/gu;
const NON_ALPHA_RE = /[^A-Za-z]/gu;

export const UNIVERSAL_ACRONYMS: ReadonlySet<string> = new Set([
  "AI",
  "AM",
  "ATM",
  "CEO",
  "CTO",
  "DIY",
  "DM",
  "ER",
  "EU",
  "EUR",
  "FAQ",
  "GBP",
  "GPS",
  "HR",
  "ID",
  "IOS",
  "IT",
  "LA",
  "NYC",
  "OK",
  "PC",
  "PDF",
  "PM",
  "PR",
  "SF",
  "TV",
  "UK",
  "URL",
  "US",
  "USA",
  "USD",
  "VIP",
]);

function isAcronymDefinedInline(text: string, acronym: string): boolean {
  const parenDef = new RegExp(`\\(${acronym}\\)`, "iu");
  const afterDef = new RegExp(`\\b${acronym}\\s*\\([^)]{3,}\\)`, "iu");
  return parenDef.test(text) || afterDef.test(text);
}

function isAllCapsShoutingLine(line: string): boolean {
  const letters = line.replaceAll(NON_ALPHA_RE, "");
  return letters.length >= 12 && letters === letters.toUpperCase();
}

function collectPatternFindings(
  target: string,
  specs: readonly PatternSpec[],
): InsiderLintFinding[] {
  const findings: InsiderLintFinding[] = [];
  for (const spec of specs) {
    const match = spec.pattern.exec(target);
    if (match !== null) {
      findings.push({
        code: spec.code,
        severity: spec.severity,
        match: match[0],
        message: spec.message,
        suggestion: spec.suggestion,
      });
    }
  }
  return findings;
}

function collectUndefinedAcronyms(
  text: string,
  knownAcronyms: readonly string[] | undefined,
): string[] {
  if (isAllCapsShoutingLine(text)) {
    return [];
  }
  const allowed = new Set(UNIVERSAL_ACRONYMS);
  if (knownAcronyms !== undefined) {
    for (const item of knownAcronyms) {
      allowed.add(item.trim().toUpperCase());
    }
  }
  const seen = new Set<string>();
  const undefinedAcronyms: string[] = [];
  for (const token of text.match(ACRONYM_TOKEN_RE) ?? []) {
    if (seen.has(token) || allowed.has(token)) {
      continue;
    }
    seen.add(token);
    if (!isAcronymDefinedInline(text, token)) {
      undefinedAcronyms.push(token);
    }
  }
  return undefinedAcronyms;
}

export function lintInsiderOpeners(
  text: string,
  options: InsiderLintOptions = {},
): InsiderOpenerLintResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return {
      hasIssues: true,
      findings: [
        {
          code: "EMPTY_POST",
          severity: "error",
          match: "",
          message: "Post text is empty.",
          suggestion: "Write a concrete first line a stranger can grasp immediately.",
        },
      ],
      undefinedAcronyms: [],
    };
  }

  const firstLine = getFirstLine(trimmed);
  const openerFindings = collectPatternFindings(firstLine, INSIDER_OPENER_PATTERNS);
  const contextFindings = collectPatternFindings(trimmed, ASSUMED_CONTEXT_PATTERNS);
  const undefinedAcronyms = collectUndefinedAcronyms(trimmed, options.knownAcronyms);
  const acronymFindings: InsiderLintFinding[] = undefinedAcronyms.map((token) => ({
    code: "UNDEFINED_ACRONYM",
    severity: "warning",
    match: token,
    message: `Undefined acronym "${token}" alienates readers outside your immediate bubble.`,
    suggestion: `Spell out "${token}" in plain English or define it inline once.`,
  }));

  const findings = [...openerFindings, ...contextFindings, ...acronymFindings];
  return { hasIssues: findings.length > 0, findings, undefinedAcronyms };
}
