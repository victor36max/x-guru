export interface PublishGateChecksInput {
  readonly strangerUnderstands: boolean;
  readonly stopForFirstLine: boolean;
  readonly clearSenderAndRecipient: boolean;
  readonly onlyIKnowDetail: boolean;
  readonly canStayAndAnswer: boolean;
  readonly readAloudConfirmed?: boolean;
}

export type PublishGateDecision = "pass" | "rewrite_line_1" | "rework_or_trash";

export interface PublishGateCheckItem {
  readonly key:
    | "strangerUnderstands"
    | "stopForFirstLine"
    | "clearSenderAndRecipient"
    | "onlyIKnowDetail"
    | "canStayAndAnswer";
  readonly question: string;
  readonly passed: boolean;
}

export interface PublishGateResult {
  readonly score: number;
  readonly total: 5;
  readonly decision: PublishGateDecision;
  readonly gatePassed: boolean;
  readonly readAloudConfirmed: boolean;
  readonly checks: readonly PublishGateCheckItem[];
  readonly failedChecks: readonly PublishGateCheckItem[];
  readonly message: string;
}

export const SCRATCHPAD_TTL_HOURS = 24;
export const SCRATCHPAD_WARNING_HOURS = 18;
export const SCRATCHPAD_TTL_MS = SCRATCHPAD_TTL_HOURS * 60 * 60 * 1000;

export type ScratchpadStatus = "fresh" | "expiring_soon" | "ship_or_trash";

export interface ScratchpadExpiryResult {
  readonly status: ScratchpadStatus;
  readonly ageHours: number;
  readonly remainingMs: number;
  readonly requiresShipOrTrash: boolean;
  readonly message: string;
}

export interface LinkSplitOptions {
  readonly keepXStatusLinks?: boolean;
  readonly replyPrefix?: string;
}

export interface LinkSplitResult {
  readonly hasLinks: boolean;
  readonly extractedLinks: readonly string[];
  readonly mainPost: string;
  readonly replyText: string | null;
  readonly originalBody: string;
}

const URL_RE = /\b(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/giu;
const X_STATUS_URL_RE = /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/[^/]+\/status\/\d+/iu;
const TRAILING_PUNCT_RE = /[.,!?;:)\]]+$/u;
const LINE_SPLIT_RE = /\r?\n/u;
const MULTI_SPACE_RE = /[ \t]{2,}/gu;
const SPACE_BEFORE_PUNCT_RE = /\s+([.,!?;:])/gu;
const MULTI_NEWLINE_RE = /\n{3,}/gu;

function buildPublishGateChecks(input: PublishGateChecksInput): readonly PublishGateCheckItem[] {
  return [
    {
      key: "strangerUnderstands",
      question: "Would a stranger understand this?",
      passed: input.strangerUnderstands,
    },
    {
      key: "stopForFirstLine",
      question: "Is the first line something I'd stop for?",
      passed: input.stopForFirstLine,
    },
    {
      key: "clearSenderAndRecipient",
      question: "Who will send it, and to whom?",
      passed: input.clearSenderAndRecipient,
    },
    {
      key: "onlyIKnowDetail",
      question: "Is there one detail in it that only I could know?",
      passed: input.onlyIKnowDetail,
    },
    {
      key: "canStayAndAnswer",
      question: "Can I stay for a while and answer people?",
      passed: input.canStayAndAnswer,
    },
  ];
}

export function evaluatePublishGate(input: PublishGateChecksInput): PublishGateResult {
  const checks = buildPublishGateChecks(input);
  const failedChecks = checks.filter((check) => !check.passed);
  const score = 5 - failedChecks.length;
  const readAloudConfirmed = input.readAloudConfirmed === true;

  let decision: PublishGateDecision;
  let message: string;
  if (score >= 4) {
    decision = "pass";
    message = readAloudConfirmed
      ? `${String(score)}/5 checks passed and read aloud confirmed — post it now.`
      : `${String(score)}/5 checks passed — read it out loud once, then post it.`;
  } else if (score === 3) {
    decision = "rewrite_line_1";
    message = "3/5 checks passed: rewrite the first line and post it. Do not park it in drafts.";
  } else {
    decision = "rework_or_trash";
    message = `${String(score)}/5 checks passed: fix the missing checks now or trash it — drafts are where good posts go to be forgotten.`;
  }

  return {
    score,
    total: 5,
    decision,
    gatePassed: decision === "pass",
    readAloudConfirmed,
    checks,
    failedChecks,
    message,
  };
}

export function evaluateScratchpadExpiry(
  createdAtMs: number,
  nowMs: number,
): ScratchpadExpiryResult {
  const elapsedMs = Math.max(0, nowMs - createdAtMs);
  const ageHours = Number((elapsedMs / (60 * 60 * 1000)).toFixed(2));
  const remainingMs = Math.max(0, SCRATCHPAD_TTL_MS - elapsedMs);

  if (elapsedMs >= SCRATCHPAD_TTL_MS) {
    return {
      status: "ship_or_trash",
      ageHours,
      remainingMs: 0,
      requiresShipOrTrash: true,
      message: `Unfinished for ${String(Math.floor(ageHours))}h (>=24h). Ship it now or trash it — zero drafts graveyard.`,
    };
  }
  if (ageHours >= SCRATCHPAD_WARNING_HOURS) {
    const remainingHours = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
    return {
      status: "expiring_soon",
      ageHours,
      remainingMs,
      requiresShipOrTrash: false,
      message: `${String(remainingHours)}h left before the 24h Ship-or-Trash gate. Finish and post it.`,
    };
  }
  return {
    status: "fresh",
    ageHours,
    remainingMs,
    requiresShipOrTrash: false,
    message: `Active scratchpad (${String(ageHours)}h old; expires to Ship-or-Trash at 24h).`,
  };
}

export function splitExternalLinks(body: string, options: LinkSplitOptions = {}): LinkSplitResult {
  const keepXStatusLinks = options.keepXStatusLinks === true;
  const replyPrefix = options.replyPrefix?.trim() ?? "";
  const extractedLinks: string[] = [];

  const mainWithLinksRemoved = body.replaceAll(URL_RE, (rawMatch) => {
    const trailingMatch = TRAILING_PUNCT_RE.exec(rawMatch);
    const trailingPunct = trailingMatch === null ? "" : trailingMatch[0];
    const cleanUrl =
      trailingPunct.length > 0
        ? rawMatch.slice(0, rawMatch.length - trailingPunct.length)
        : rawMatch;
    if (keepXStatusLinks && X_STATUS_URL_RE.test(cleanUrl)) {
      return rawMatch;
    }
    extractedLinks.push(cleanUrl);
    return trailingPunct;
  });

  if (extractedLinks.length === 0) {
    return {
      hasLinks: false,
      extractedLinks: [],
      mainPost: body.trim(),
      replyText: null,
      originalBody: body,
    };
  }

  const mainPost = mainWithLinksRemoved
    .split(LINE_SPLIT_RE)
    .map((line) =>
      line.replaceAll(MULTI_SPACE_RE, " ").replaceAll(SPACE_BEFORE_PUNCT_RE, "$1").trim(),
    )
    .join("\n")
    .replaceAll(MULTI_NEWLINE_RE, "\n\n")
    .trim();

  const linksJoined = extractedLinks.join("\n");
  const replyText = replyPrefix.length > 0 ? `${replyPrefix}\n${linksJoined}` : linksJoined;
  return { hasLinks: true, extractedLinks, mainPost, replyText, originalBody: body };
}
