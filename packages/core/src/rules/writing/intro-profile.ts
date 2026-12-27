import { type MutualCircleEvaluation, evaluateMutualCircle } from "../analytics/mutual-circle.js";
import { type BioPinnedLinkScanResult, scanBioAndPinnedLinks } from "./profile-links.js";
import { normalizeWhitespace } from "./shared.js";

export const INTRO_TIMER_DURATION_SEC = 600;
export const INTRO_TIMER_WARNING_THRESHOLD_SEC = 120;

export type IntroTimerPhase = "idle" | "running" | "warning" | "locked";

export interface IntroTimerState {
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingSec: number;
  readonly phase: IntroTimerPhase;
  readonly isLocked: boolean;
  readonly formattedRemaining: string;
  readonly message: string;
}

export interface ProfileMatchInput {
  readonly faceBiggerThanBackground: boolean;
  readonly readerBenefitBio: boolean;
  readonly pinnedFourLines: boolean;
  readonly topFivePostsMatch: boolean;
  readonly bioText?: string;
  readonly pinnedPostText?: string;
  readonly followingCount?: number;
  readonly mutualCount?: number;
}

export interface ProfileMatchCheck {
  readonly key:
    | "faceBiggerThanBackground"
    | "readerBenefitBio"
    | "pinnedFourLines"
    | "topFivePostsMatch";
  readonly label: string;
  readonly passed: boolean;
  readonly guidance: string;
}

export interface BioLintResult {
  readonly hasCorporateTitle: boolean;
  readonly hasInsiderTitleOnly: boolean;
  readonly hasReaderBenefit: boolean;
  readonly issues: readonly string[];
}

export interface ProfileMatchResult {
  readonly passed: boolean;
  readonly score: number;
  readonly total: 4;
  readonly checks: readonly ProfileMatchCheck[];
  readonly bioLint: BioLintResult | null;
  readonly linkScan: BioPinnedLinkScanResult;
  readonly mutualCircle: MutualCircleEvaluation | null;
  readonly mutualDensityWarning: string | null;
}

const CORPORATE_BIO_TITLE_RE =
  /\b(?:vp\s+of|svp|evp|director\s+of|staff\s+engineer|principal\s+engineer|senior\s+manager|head\s+of|ex-(?:google|meta|faang|amazon|apple|netflix|stripe|uber)|managing\s+partner|chief\s+of\s+staff)\b/iu;

const READER_BENEFIT_RE =
  /\b(?:you|your|sharing|writing\s+about|charts|lessons|notes|how\s+to|daily|weekly|stories|breakdown|building\s+in\s+public|tips|rules)\b/iu;

export function formatTimerSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function createIntroTimerState(
  elapsedSec = 0,
  durationSec = INTRO_TIMER_DURATION_SEC,
): IntroTimerState {
  const safeDuration = Math.max(1, Math.floor(durationSec));
  const safeElapsed = Math.max(0, Math.min(safeDuration, Math.floor(elapsedSec)));
  const remainingSec = safeDuration - safeElapsed;

  let phase: IntroTimerPhase;
  let message: string;

  if (safeElapsed === 0) {
    phase = "idle";
    message = "10:00 cap ready. Write four true lines and stop before you over-polish them.";
  } else if (remainingSec === 0) {
    phase = "locked";
    message =
      "Time's up (10:00). In eleven minutes you'll start improving it and ruin it — ship what you have.";
  } else if (remainingSec <= INTRO_TIMER_WARNING_THRESHOLD_SEC) {
    phase = "warning";
    message = `Under 2 minutes left (${formatTimerSeconds(remainingSec)}). Stop polishing adjectives and lock the 4 lines.`;
  } else {
    phase = "running";
    message = `${formatTimerSeconds(remainingSec)} remaining. Keep it concrete and short enough to be true.`;
  }

  return {
    durationSec: safeDuration,
    elapsedSec: safeElapsed,
    remainingSec,
    phase,
    isLocked: phase === "locked",
    formattedRemaining: formatTimerSeconds(remainingSec),
    message,
  };
}

export function advanceIntroTimer(state: IntroTimerState, deltaSec: number): IntroTimerState {
  const safeDelta = Math.max(0, Math.floor(deltaSec));
  return createIntroTimerState(state.elapsedSec + safeDelta, state.durationSec);
}

export function lintProfileBio(bioText: string): BioLintResult {
  const normalized = normalizeWhitespace(bioText);
  if (normalized.length === 0) {
    return {
      hasCorporateTitle: false,
      hasInsiderTitleOnly: false,
      hasReaderBenefit: false,
      issues: ["Bio is empty — tell strangers what they get if they follow you."],
    };
  }

  const hasCorporateTitle = CORPORATE_BIO_TITLE_RE.test(normalized);
  const hasReaderBenefit = READER_BENEFIT_RE.test(normalized);
  const hasInsiderTitleOnly = hasCorporateTitle && !hasReaderBenefit;
  const issues: string[] = [];

  if (hasInsiderTitleOnly) {
    issues.push(
      "Bio relies on internal job titles without telling a stranger what they get if they stay.",
    );
  } else {
    if (hasCorporateTitle) {
      issues.push(
        "Drop internal corporate job titles — strangers care what they get if they stay, not org-chart labels.",
      );
    }
    if (!hasReaderBenefit) {
      issues.push(
        "Make the reader benefit explicit — state what topics, stories, or charts they get by following.",
      );
    }
  }

  return { hasCorporateTitle, hasInsiderTitleOnly, hasReaderBenefit, issues };
}

function buildProfileMatchChecks(
  input: ProfileMatchInput,
  bioCheckPassed: boolean,
): readonly ProfileMatchCheck[] {
  return [
    {
      key: "faceBiggerThanBackground",
      label: "Face bigger than background",
      passed: input.faceBiggerThanBackground,
      guidance: "Use a clear portrait photo where your face is larger than the background.",
    },
    {
      key: "readerBenefitBio",
      label: "Bio states reader benefit",
      passed: bioCheckPassed,
      guidance:
        "Say what a visitor gets if they stay; drop job titles that only make sense inside your company.",
    },
    {
      key: "pinnedFourLines",
      label: "4-line intro pinned",
      passed: input.pinnedFourLines,
      guidance: "Pin your 4-line introduction as your shop window at the top of your profile.",
    },
    {
      key: "topFivePostsMatch",
      label: "Top 5 posts match the hook",
      passed: input.topFivePostsMatch,
      guidance:
        "Keep recent posts under your pinned intro consistent with what brought visitors in.",
    },
  ];
}

export function evaluateProfileMatch(input: ProfileMatchInput): ProfileMatchResult {
  const bioLint = input.bioText === undefined ? null : lintProfileBio(input.bioText);
  const bioCheckPassed =
    input.readerBenefitBio &&
    (bioLint === null || (bioLint.hasReaderBenefit && !bioLint.hasCorporateTitle));
  const checks = buildProfileMatchChecks(input, bioCheckPassed);
  const score = checks.filter((check) => check.passed).length;
  const linkScan = scanBioAndPinnedLinks({
    bioText: input.bioText,
    pinnedPostText: input.pinnedPostText,
  });
  const mutualCircle =
    input.followingCount !== undefined || input.mutualCount !== undefined
      ? evaluateMutualCircle({
          mutualCount: input.mutualCount ?? 0,
          followingCount: input.followingCount,
        })
      : null;

  return {
    passed: score === 4,
    score,
    total: 4,
    checks,
    bioLint,
    linkScan,
    mutualCircle,
    mutualDensityWarning: mutualCircle?.lowMutualDensityWarning ?? null,
  };
}
