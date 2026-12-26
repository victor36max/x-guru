import { countWords, normalizeWhitespace, splitNonEmptyLines } from "./shared.js";

export interface FourLineIntroInput {
  readonly line1: string;
  readonly line2: string;
  readonly line3: string;
  readonly line4: string;
}

export type SlotStatus = "pass" | "warn" | "fail";

export interface IntroSlotValidation {
  readonly slot: 1 | 2 | 3 | 4;
  readonly label: string;
  readonly text: string;
  readonly status: SlotStatus;
  readonly issues: readonly string[];
}

export interface FourLineIntroValidation {
  readonly valid: boolean;
  readonly hasSplinter: boolean;
  readonly detectedCliches: readonly string[];
  readonly line2WordCount: number;
  readonly totalWordCount: number;
  readonly slots: readonly [
    IntroSlotValidation,
    IntroSlotValidation,
    IntroSlotValidation,
    IntroSlotValidation,
  ];
}

const NUMBER_RE =
  /\b(?:\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\b/iu;

const LINE3_CLICHE_PATTERNS: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  { label: "passionate about", pattern: /\bpassionate\s+about\b/iu },
  { label: "future of", pattern: /\bfuture\s+of\b/iu },
  {
    label: "helping people",
    pattern: /\bhelping\s+(?:people|founders|brands|businesses|others)\b/iu,
  },
  { label: "on a mission", pattern: /\bon\s+a\s+mission\b/iu },
  { label: "disrupting", pattern: /\bdisrupt(?:ing|or|ion)\b/iu },
  { label: "making the world", pattern: /\bmaking\s+the\s+world\b/iu },
  { label: "building the future", pattern: /\bbuilding\s+the\s+future\b/iu },
  { label: "thought leader", pattern: /\bthought\s+leader\b/iu },
  { label: "leveraging", pattern: /\bleverag(?:e|ing)\b/iu },
  { label: "synergy", pattern: /\bsynerg(?:y|ies|istic)\b/iu },
  { label: "empowering", pattern: /\bempower(?:ing|ment)\b/iu },
  { label: "unlocking", pattern: /\bunlock(?:ing)?\s+(?:potential|growth|value)\b/iu },
  { label: "innovative solutions", pattern: /\binnovative\s+solutions\b/iu },
  { label: "sharing insights", pattern: /\bsharing\s+(?:insights|thoughts|value)\b/iu },
];

const SPLINTER_MARKERS_RE =
  /\b(?:never|won'?t|refuse|quit|stupid|weird|odd|broke|failed|including|between|since\s+\d{4}|at\s+\d|from\s+\d|\d+\s?(?:am|pm)|in\s+public|every\s+dollar|night\s+shifts?|without|against|instead\s+of)\b/iu;

const AUDIENCE_CALL_RE =
  /\b(?:looking\s+(?:for|to\s+connect|to\s+meet)|want\s+to\s+(?:meet|connect|talk)|fellow|anyone\s+who|people\s+who|builders|founders|parents|nurses|engineers|writers|designers|students|devs|makers|creators)\b/iu;

const VAGUE_AUDIENCE_RE =
  /\b(?:everyone|everybody|anyone\s+and\s+everyone|like-?minded\s+people|my\s+industry|cool\s+people|good\s+vibes|interesting\s+people|ambitious\s+people)\b/iu;

export function parseFourLineIntro(rawText: string): FourLineIntroInput {
  const lines = splitNonEmptyLines(rawText);
  return {
    line1: lines[0] ?? "",
    line2: lines[1] ?? "",
    line3: lines[2] ?? "",
    line4: lines[3] ?? "",
  };
}

function validateIntroLine1(line1: string): IntroSlotValidation {
  const issues: string[] = [];
  if (line1.length === 0) {
    issues.push("Line 1 is required: state one concrete fact with a number.");
  } else {
    if (!NUMBER_RE.test(line1)) {
      issues.push(
        "Line 1 needs a concrete number (age, years in a job, kids, countries, failed companies).",
      );
    }
    if (countWords(line1) > 14) {
      issues.push("Line 1 is too long — keep it short enough to be true without adjectives.");
    }
  }
  return {
    slot: 1,
    label: "Fact with a number",
    text: line1,
    status: issues.length === 0 ? "pass" : "fail",
    issues,
  };
}

function validateIntroLine2(line2: string): {
  readonly slot: IntroSlotValidation;
  readonly wordCount: number;
} {
  const issues: string[] = [];
  const wordCount = countWords(line2);
  let status: SlotStatus = "pass";
  if (line2.length === 0) {
    issues.push('Line 2 is required: state what you are in two words (e.g. "Solo founder").');
    status = "fail";
  } else if (wordCount === 3) {
    issues.push(
      'Line 2 has 3 words — tighten to 2 words if possible (e.g. "Solo founder", "Night nurse").',
    );
    status = "warn";
  } else if (wordCount !== 2) {
    issues.push(
      `Line 2 has ${String(wordCount)} words — describe what you are in two plain words.`,
    );
    status = "fail";
  }
  return {
    wordCount,
    slot: { slot: 2, label: "Two-word role", text: line2, status, issues },
  };
}

function validateIntroLine3(line3: string): {
  readonly slot: IntroSlotValidation;
  readonly hasSplinter: boolean;
  readonly detectedCliches: readonly string[];
} {
  const issues: string[] = [];
  const detectedCliches = LINE3_CLICHE_PATTERNS.filter((item) => item.pattern.test(line3)).map(
    (item) => item.label,
  );
  const hasSplinter =
    line3.length > 0 &&
    detectedCliches.length === 0 &&
    (SPLINTER_MARKERS_RE.test(line3) || NUMBER_RE.test(line3));

  let status: SlotStatus = "pass";
  if (line3.length === 0) {
    issues.push("Line 3 is required: say what you're doing and leave the odd/honest splinter in.");
    status = "fail";
  } else if (detectedCliches.length > 0) {
    issues.push(
      `Cut bio clichés (${detectedCliches.join(", ")}) — replace with a concrete, slightly odd detail ("splinter").`,
    );
    status = "fail";
  } else if (!hasSplinter) {
    issues.push(
      "Add a concrete splinter — the specific detail, constraint, time, or stance you'd normally hide.",
    );
    status = "warn";
  }
  return {
    hasSplinter,
    detectedCliches,
    slot: { slot: 3, label: "What you're doing + splinter", text: line3, status, issues },
  };
}

function validateIntroLine4(line4: string): IntroSlotValidation {
  const issues: string[] = [];
  let status: SlotStatus = "pass";
  if (line4.length === 0) {
    issues.push("Line 4 is required: name the specific people you want to meet.");
    status = "fail";
  } else if (VAGUE_AUDIENCE_RE.test(line4)) {
    issues.push("Line 4 is too generic — be specific so the right person feels called by name.");
    status = "fail";
  } else if (!AUDIENCE_CALL_RE.test(line4) || countWords(line4) < 3) {
    issues.push(
      'Make Line 4 an explicit, specific invitation (e.g. "Looking for people who changed careers after 25").',
    );
    status = "warn";
  }
  return { slot: 4, label: "Specific audience to meet", text: line4, status, issues };
}

export function validateFourLineIntro(input: FourLineIntroInput): FourLineIntroValidation {
  const line1 = normalizeWhitespace(input.line1);
  const line2 = normalizeWhitespace(input.line2);
  const line3 = normalizeWhitespace(input.line3);
  const line4 = normalizeWhitespace(input.line4);

  const slot1 = validateIntroLine1(line1);
  const line2Result = validateIntroLine2(line2);
  const line3Result = validateIntroLine3(line3);
  const slot4 = validateIntroLine4(line4);

  const slots: readonly [
    IntroSlotValidation,
    IntroSlotValidation,
    IntroSlotValidation,
    IntroSlotValidation,
  ] = [slot1, line2Result.slot, line3Result.slot, slot4];

  return {
    valid: slots.every((slot) => slot.status !== "fail"),
    hasSplinter: line3Result.hasSplinter,
    detectedCliches: line3Result.detectedCliches,
    line2WordCount: line2Result.wordCount,
    totalWordCount:
      countWords(line1) + line2Result.wordCount + countWords(line3) + countWords(line4),
    slots,
  };
}
