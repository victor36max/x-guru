import type { CommentMineClusterType } from "../db/types.js";
import { HITL_RULE_TEXT } from "../rules/writing/ai-prompts.js";
import type { V2CommentInput, V2CommentMineCluster, V2CommentMineResult } from "./types.js";

export const V2_SUGGESTED_OPENERS: readonly string[] = [
  "Read every comment. Added everything you said was missing.",
  "V2, full edition. Read every reply under the first one and fixed the gaps.",
  "You asked for the missing half. Added it below.",
];

const YOU_FORGOT_PATTERNS: readonly RegExp[] = [
  /\byou\s+forgot\b/iu,
  /\bforgot\s+(?:to|about)\b/iu,
  /\bmissing\b/iu,
  /\bwhere(?:'s|\s+is|\s+are)\b/iu,
  /\bleft\s+out\b/iu,
  /\bdidn'?t\s+(?:mention|include|add)\b/iu,
  /\bshould\s+(?:add|include)\b/iu,
  /\badd\s+[a-z0-9]/iu,
  /\bwhat\s+about\b/iu,
];

const THIS_IS_WRONG_PATTERNS: readonly RegExp[] = [
  /\bthis\s+is\s+wrong\b/iu,
  /\bwrong\s+because\b/iu,
  /\bdisagree\b/iu,
  /\bincorrect\b/iu,
  /\bnot\s+true\b/iu,
  /\bactually[, ]/iu,
  /\bmisleading\b/iu,
  /\bno\s+way\b/iu,
  /\btoo\s+(?:high|low)\b/iu,
  /\bshould\s+be\s+(?:higher|lower)\b/iu,
];

const PERSONAL_STORY_PATTERNS: readonly RegExp[] = [
  /\b(?:my|our)\s+(?:wife|husband|kids?|son|daughter|dad|mom|company|startup|boss|team)\b/iu,
  /\byears?\s+ago\b/iu,
  /\bhappened\s+to\s+me\b/iu,
  /\bwe\s+tried\b/iu,
];

const CLUSTER_LABELS: Readonly<Record<CommentMineClusterType, string>> = {
  you_forgot: 'Missing items ("you forgot" gaps)',
  this_is_wrong: 'Precise objections ("this is wrong because")',
  best_story: "Reader lived stories worth quoting",
  question: "Unanswered reader questions",
};

const CLUSTER_ORDER: readonly CommentMineClusterType[] = [
  "you_forgot",
  "this_is_wrong",
  "best_story",
  "question",
];

function classifyV2Comment(text: string): CommentMineClusterType {
  for (const pattern of YOU_FORGOT_PATTERNS) {
    if (pattern.test(text)) {
      return "you_forgot";
    }
  }
  for (const pattern of THIS_IS_WRONG_PATTERNS) {
    if (pattern.test(text)) {
      return "this_is_wrong";
    }
  }
  if (text.trim().endsWith("?")) {
    return "question";
  }
  for (const pattern of PERSONAL_STORY_PATTERNS) {
    if (pattern.test(text)) {
      return "best_story";
    }
  }
  return "question";
}

function buildMinerPromptText(sourcePostBody: string, cleanedComments: readonly string[]): string {
  return [
    "V2 Same-Day Comment Miner (Ch 11):",
    'Group these replies into: (1) every "you forgot" missing item, (2) every "this is wrong because" precise objection, and (3) the best reader stories.',
    `IRONCLAD RULE: ${HITL_RULE_TEXT} Do NOT write the final V2 post — only return grouped gaps and objections.`,
    sourcePostBody.trim().length > 0 ? `\nOriginal V1 post:\n${sourcePostBody.trim()}` : "",
    cleanedComments.length > 0
      ? `\nReplies (${String(cleanedComments.length)}):\n${cleanedComments.map((c, idx) => `${String(idx + 1)}. ${c}`).join("\n")}`
      : "",
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}

/**
 * Ch 11 V2 Same-Day Comment Gap & Objection Miner (100% deterministic offline + prompt pack).
 */
export function mineV2Comments(
  comments: readonly V2CommentInput[],
  sourcePostBody = "",
): V2CommentMineResult {
  const buckets: Record<CommentMineClusterType, string[]> = {
    you_forgot: [],
    this_is_wrong: [],
    best_story: [],
    question: [],
  };

  const cleanedComments: string[] = [];
  for (const comment of comments) {
    const trimmed = comment.text.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const author = comment.authorHandle?.trim();
    const label =
      author !== undefined && author.length > 0
        ? `@${author.replace(/^@/u, "")}: ${trimmed}`
        : trimmed;
    cleanedComments.push(label);
    buckets[classifyV2Comment(trimmed)].push(label);
  }

  const clusters: V2CommentMineCluster[] = [];
  for (const clusterType of CLUSTER_ORDER) {
    const samples = buckets[clusterType];
    if (samples.length > 0) {
      clusters.push({
        clusterType,
        clusterLabel: CLUSTER_LABELS[clusterType],
        commentCount: samples.length,
        sampleComments: samples.slice(0, 10),
      });
    }
  }

  return {
    totalComments: cleanedComments.length,
    clusters,
    youForgotCount: buckets.you_forgot.length,
    thisIsWrongCount: buckets.this_is_wrong.length,
    suggestedV2Openers: V2_SUGGESTED_OPENERS,
    suggestedBridgeReply:
      "Read every comment here and built V2 with everything you said was missing -> [link V2 post]",
    promptText: buildMinerPromptText(sourcePostBody, cleanedComments),
  };
}
