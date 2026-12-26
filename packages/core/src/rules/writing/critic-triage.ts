import { countWords, normalizeWhitespace } from "./shared.js";

export type CriticBucket = "funny" | "precise" | "mute";
export type CriticAction = "answer" | "learn_for_v2" | "mute";

export interface CriticTriageInput {
  readonly text: string;
  readonly isAbusiveOverride?: boolean;
}

export interface CriticTriageResult {
  readonly bucket: CriticBucket;
  readonly action: CriticAction;
  readonly v2Candidate: boolean;
  readonly reasons: readonly string[];
  readonly guidance: string;
}

const HOSTILE_ABUSE_RE =
  /\b(?:idiot|moron|stupid|clown|trash|garbage|shut\s+up|stfu|nobody\s+asked|delete\s+this|touch\s+grass|loser|scam|scammer|grifter|fake\s+as|ratio|cope|cringe|pathetic|braindead|bot\s+account)\b/iu;
const PRECISE_CRITIC_RE =
  /\b(?:you\s+(?:forgot|missed|left\s+out|skipped)|this\s+is\s+wrong\s+because|actually,|inaccurate|missing\s+|except\s+(?:for|when)|doesn'?t\s+account\s+for|what\s+about\s+|counterexample|data\s+shows|source\s+says|not\s+true\s+in|depends\s+on\s+(?:whether|the\s+country|state|age)|should\s+be\s+\d|correction:)\b/iu;
const FUNNY_CRITIC_RE =
  /\b(?:lol|lmao|lmfao|haha+|bro\s+really|personally\s+attacked|calling\s+me\s+out|guilty\s+as\s+charged|plot\s+twist|i'?m\s+in\s+this\s+(?:picture|chart)|my\s+wife\s+just\s+sent\s+me\s+this|respectfully\s+delete|uncalled\s+for|how\s+dare\s+you)\b|(?:😂|🤣|😭|💀)/iu;
const NUMBER_DATA_RE = /\b\d+(?:[.,]\d+)?%?\b|\$\d+/u;

function buildMuteResult(reason: string, guidance: string): CriticTriageResult {
  return { bucket: "mute", action: "mute", v2Candidate: false, reasons: [reason], guidance };
}

function classifyNonAbusiveCritic(normalized: string, hasAbuse: boolean): CriticTriageResult {
  const hasPrecise = PRECISE_CRITIC_RE.test(normalized);
  const hasNumberOrData = NUMBER_DATA_RE.test(normalized);

  if (hasPrecise || (hasNumberOrData && countWords(normalized) >= 6 && !hasAbuse)) {
    const reasons: string[] = [];
    if (hasPrecise) {
      reasons.push("Identifies a specific gap, correction, or counter-case.");
    }
    if (hasNumberOrData) {
      reasons.push("Brings concrete numbers or factual evidence.");
    }
    return {
      bucket: "precise",
      action: "learn_for_v2",
      v2Candidate: true,
      reasons,
      guidance: "Learn from the precise ones — capture this objection to sharpen V2.",
    };
  }
  if (FUNNY_CRITIC_RE.test(normalized)) {
    return {
      bucket: "funny",
      action: "answer",
      v2Candidate: false,
      reasons: ["Playful or humorous pushback that rewards a quick human reply."],
      guidance: "Answer the funny ones — witty exchanges keep the thread warm.",
    };
  }
  return buildMuteResult(
    "No clear humor or precise actionable critique detected.",
    "Mute the rest — save energy for funny or precise replies.",
  );
}

export function triageCriticComment(input: CriticTriageInput): CriticTriageResult {
  const normalized = normalizeWhitespace(input.text);
  if (input.isAbusiveOverride === true || normalized.length === 0) {
    return buildMuteResult(
      normalized.length === 0
        ? "Empty or content-free comment."
        : "Marked abusive/hostile by user.",
      "Mute and move on — never waste your 2-hour window arguing with hostility.",
    );
  }

  const hasAbuse = HOSTILE_ABUSE_RE.test(normalized);
  if (hasAbuse && !PRECISE_CRITIC_RE.test(normalized)) {
    return buildMuteResult(
      "Contains low-effort hostility or ad-hominem language without a usable correction.",
      "Mute the rest — protect your attention and keep answering real readers.",
    );
  }
  return classifyNonAbusiveCritic(normalized, hasAbuse);
}
