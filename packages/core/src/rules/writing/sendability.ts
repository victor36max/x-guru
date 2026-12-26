import { countWords, normalizeWhitespace } from "./shared.js";

export type SendabilityIssueCode =
  | "MISSING_RECIPIENT"
  | "MISSING_REASON"
  | "VAGUE_RECIPIENT"
  | "VAGUE_REASON"
  | "REASON_TOO_SHORT";

export interface SendabilityIssue {
  readonly code: SendabilityIssueCode;
  readonly field: "recipient" | "reason";
  readonly message: string;
}

export interface SendabilityInput {
  readonly recipient: string;
  readonly reason: string;
}

export interface SendabilityValidation {
  readonly valid: boolean;
  readonly recipient: string;
  readonly reason: string;
  readonly formattedSentence: string;
  readonly specificityScore: number;
  readonly issues: readonly SendabilityIssue[];
}

const VAGUE_RECIPIENT_PATTERNS: readonly RegExp[] = [
  /^(?:people\s+in\s+)?(?:my|the|our)\s+(?:industry|niche|space|field|sector|market|network|audience|community|followers?)$/iu,
  /^(?:everyone|everybody|anyone|anybody|people|folks|users|consumers|readers|followers|professionals|stakeholders|thought\s+leaders|the\s+general\s+public|people\s+online|the\s+internet|all\s+of\s+x|all\s+of\s+twitter)$/iu,
  /^(?:other\s+)?(?:people|professionals)\s+(?:like\s+me|in\s+tech|in\s+business)$/iu,
];

const VAGUE_REASON_PATTERNS: readonly RegExp[] = [
  /^(?:they(?:'ll|\s+will)?\s+find\s+(?:it|this)\s+)?(?:insightful|interesting|useful|valuable|helpful|informative|relevant|inspiring|motivating|thought-provoking|good|great|cool|nice)\.?$/iu,
  /^(?:it(?:'s|\s+is)\s+)?(?:so\s+|very\s+|really\s+)?(?:insightful|interesting|useful|valuable|helpful|informative|relevant|good\s+advice|great\s+content|worth\s+reading|a\s+good\s+read)\.?$/iu,
  /^(?:they\s+should\s+(?:read|know|see)\s+(?:it|this))\.?$/iu,
];

const SPECIFIC_RELATIONSHIP_RE =
  /\b(?:husband|wife|partner|spouse|mom|mother|dad|father|sister|brother|friend|best\s+friend|co-?founder|cofounder|boss|manager|teammate|coworker|colleague|nurse|doctor|teacher|parent|neighbor|unit|squad|group\s+chat|roommate|ex|client|designer|engineer|developer)\b/iu;

const SENDABILITY_SENTENCE_RE =
  /^someone\s+will\s+send\s+this\s+to\s+(.+?)\s+because\s+(.+?)\.?$/iu;

export function parseSendabilitySentence(sentence: string): SendabilityInput | null {
  const normalized = normalizeWhitespace(sentence);
  const match = SENDABILITY_SENTENCE_RE.exec(normalized);
  if (match === null) {
    return null;
  }
  return {
    recipient: match[1]?.trim() ?? "",
    reason: match[2]?.trim() ?? "",
  };
}

function validateRecipientField(recipient: string): SendabilityIssue[] {
  if (recipient.length === 0) {
    return [
      {
        code: "MISSING_RECIPIENT",
        field: "recipient",
        message: 'Specify one concrete person ("her husband", "their cofounder", "a nurse").',
      },
    ];
  }
  if (VAGUE_RECIPIENT_PATTERNS.some((pattern) => pattern.test(recipient))) {
    return [
      {
        code: "VAGUE_RECIPIENT",
        field: "recipient",
        message: `"${recipient}" is a vague abstraction — name one real person someone would DM this to.`,
      },
    ];
  }
  return [];
}

function validateReasonField(reason: string): SendabilityIssue[] {
  if (reason.length === 0) {
    return [
      {
        code: "MISSING_REASON",
        field: "reason",
        message: 'Explain the exact trigger ("because he does exactly that").',
      },
    ];
  }
  const issues: SendabilityIssue[] = [];
  if (countWords(reason) < 3) {
    issues.push({
      code: "REASON_TOO_SHORT",
      field: "reason",
      message: "Reason is too brief — describe the specific reaction, habit, or situation.",
    });
  }
  if (VAGUE_REASON_PATTERNS.some((pattern) => pattern.test(reason))) {
    issues.push({
      code: "VAGUE_REASON",
      field: "reason",
      message: `"${reason}" is newsletter-speak — describe a concrete human trigger ("he does exactly that").`,
    });
  }
  return issues;
}

export function validateSendability(input: SendabilityInput): SendabilityValidation {
  const recipient = normalizeWhitespace(input.recipient);
  const reason = normalizeWhitespace(input.reason);
  const recipientIssues = validateRecipientField(recipient);
  const reasonIssues = validateReasonField(reason);
  const issues = [...recipientIssues, ...reasonIssues];

  let specificityScore = 0;
  if (recipient.length > 0 && recipientIssues.length === 0) {
    specificityScore +=
      SPECIFIC_RELATIONSHIP_RE.test(recipient) || countWords(recipient) >= 2 ? 3 : 2;
  }
  if (reason.length > 0 && reasonIssues.length === 0) {
    specificityScore += countWords(reason) >= 5 ? 3 : 2;
  }

  const formattedSentence = `Someone will send this to ${recipient.length > 0 ? recipient : "___"} because ${reason.length > 0 ? reason : "___"}.`;

  return {
    valid: issues.length === 0,
    recipient,
    reason,
    formattedSentence,
    specificityScore,
    issues,
  };
}
