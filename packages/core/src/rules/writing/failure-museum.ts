import { countWords, normalizeWhitespace } from "./shared.js";

export type FailureMuseumAntiPatternId =
  | "premature_essay"
  | "quitting_after_attempt_one"
  | "static_moving_image_video"
  | "v3_dead_horse"
  | "missing_carousel_slide"
  | "vanity_follower_begging"
  | "meta_x_growth_post";

export interface FailureMuseumInput {
  readonly text: string;
  readonly followerCount?: number;
  readonly isBookmarkableList?: boolean;
  readonly attemptCount?: number;
  readonly abandoningIdea?: boolean;
  readonly hasVideo?: boolean;
  readonly videoShowsChangeOverTime?: boolean;
  readonly versionNumber?: number;
  readonly isCarousel?: boolean;
  readonly expectedSlideCount?: number;
  readonly slides?: readonly string[];
}

export interface FailureMuseumFinding {
  readonly id: FailureMuseumAntiPatternId;
  readonly severity: "error" | "warning";
  readonly title: string;
  readonly message: string;
  readonly fix: string;
}

export interface FailureMuseumLintResult {
  readonly hasAntiPatterns: boolean;
  readonly checkedCount: 7;
  readonly findings: readonly FailureMuseumFinding[];
}

const PREMATURE_ESSAY_FOLLOWER_THRESHOLD = 5000;
const PREMATURE_ESSAY_WORD_THRESHOLD = 110;
const PREMATURE_ESSAY_CHAR_THRESHOLD = 650;

const VANITY_BEGGING_RE =
  /\b(?:(?:only\s+)?\d+\s+followers?\s+away\s+from|help\s+me\s+(?:reach|hit|get\s+to)\s+\d|refuse\s+to\s+go\s+to\s+bed\s+until|follow\s+me\s+to\s+(?:hit|reach)|road\s+to\s+\d+[kKmM]?|follow\s+for\s+follow|f4f|like\s+if\s+you\s+agree|rt\s+if\s+you\s+agree)\b/iu;

const META_X_GROWTH_RE =
  /\b(?:how\s+to\s+grow\s+on\s+(?:x|twitter)|(?:x|twitter)\s+algorithm|get\s+more\s+(?:followers|views|impressions)\s+on\s+(?:x|twitter)|go\s+viral\s+on\s+(?:x|twitter)|grow\s+your\s+(?:x|twitter)\s+account|my\s+(?:x|twitter)\s+growth\s+(?:strategy|playbook|tips))\b/iu;

function checkPrematureEssay(
  normalized: string,
  input: FailureMuseumInput,
): FailureMuseumFinding | null {
  const followerCount = input.followerCount ?? 0;
  const isLongEssay =
    countWords(normalized) >= PREMATURE_ESSAY_WORD_THRESHOLD ||
    normalized.length >= PREMATURE_ESSAY_CHAR_THRESHOLD;
  if (
    followerCount < PREMATURE_ESSAY_FOLLOWER_THRESHOLD &&
    isLongEssay &&
    input.isBookmarkableList !== true
  ) {
    return {
      id: "premature_essay",
      severity: "warning",
      title: "Premature long essay under 5K followers",
      message:
        "Under 5,000 followers, long business essays routinely stall under 1,200 views while short sharp posts outperform them.",
      fix: 'Tighten to a punchy short post, a 4-line intro, or convert into a structured bookmarkable list ("Build for Thursday").',
    };
  }
  return null;
}

function checkCarouselSlides(input: FailureMuseumInput): FailureMuseumFinding | null {
  if (input.isCarousel !== true) {
    return null;
  }
  const slides = input.slides ?? [];
  const expected = input.expectedSlideCount ?? slides.length;
  const emptySlideIndex = slides.findIndex((slide) => slide.trim().length === 0);
  if (slides.length >= 2 && slides.length >= expected && emptySlideIndex === -1) {
    return null;
  }
  return {
    id: "missing_carousel_slide",
    severity: "error",
    title: "Incomplete or missing carousel slide",
    message:
      emptySlideIndex === -1
        ? `Carousel has ${String(slides.length)} slide(s) but expected ${String(Math.max(2, expected))}.`
        : `Slide ${String(emptySlideIndex + 1)} is empty — verify every slide before posting (Ch 18 Slide Two bug).`,
    fix: "Verify every slide exists, is non-empty, and appears in the right order before shipping.",
  };
}

function checkTextAntiPatterns(normalized: string): FailureMuseumFinding[] {
  const findings: FailureMuseumFinding[] = [];
  if (VANITY_BEGGING_RE.test(normalized)) {
    findings.push({
      id: "vanity_follower_begging",
      severity: "error",
      title: "Vanity follower/like hunt",
      message:
        'Begging for a round follower milestone ("146 away from 6,000") feels good for as long as a sneeze and erodes stranger trust.',
      fix: "Delete the follower plea and publish a concrete story, chart, or useful list instead.",
    });
  }
  if (META_X_GROWTH_RE.test(normalized)) {
    findings.push({
      id: "meta_x_growth_post",
      severity: "warning",
      title: 'Meta "how to grow on X" post',
      message:
        "Posts about growing on X are consistently among the worst-performing posts — strangers want your lived topics, not meta-advice.",
      fix: "Write inside your 3 locked real-life/work pillars instead of posting X-growth meta commentary.",
    });
  }
  return findings;
}

export function lintFailureMuseum(input: FailureMuseumInput): FailureMuseumLintResult {
  const normalized = normalizeWhitespace(input.text);
  const findings: FailureMuseumFinding[] = [];

  const essayFinding = checkPrematureEssay(normalized, input);
  if (essayFinding !== null) {
    findings.push(essayFinding);
  }
  if (input.attemptCount === 1 && input.abandoningIdea === true) {
    findings.push({
      id: "quitting_after_attempt_one",
      severity: "error",
      title: "Quitting an idea after Attempt #1",
      message:
        "Attempt #1 is not failure (the exact same 4 lines got 1,868 views, then 176,602 nine days later).",
      fix: "Queue it for a 7–14 day Second-Chance retry or tweak one variable before abandoning the idea.",
    });
  }
  if (input.hasVideo === true && input.videoShowsChangeOverTime === false) {
    findings.push({
      id: "static_moving_image_video",
      severity: "warning",
      title: "Picture that moves for no reason",
      message:
        "Animated static charts stalled at ~7K views, whereas showing real change over time (e.g. 1900 -> 2026) reached 208K–607K.",
      fix: "Keep it as a sharp 2,000x2,000px static image, or show meaningful change over time in the video.",
    });
  }
  if (input.versionNumber !== undefined && input.versionNumber >= 3) {
    findings.push({
      id: "v3_dead_horse",
      severity: "warning",
      title: "V3+ dead horse (the joke is over)",
      message: `Version ${String(input.versionNumber)} of the same joke risks steep decay (3rd country chart dropped from 24M to 8,377 views).`,
      fix: "Keep the shape if it still works, but switch to a fresh topic instead of milking V3 of the same joke.",
    });
  }
  const carouselFinding = checkCarouselSlides(input);
  if (carouselFinding !== null) {
    findings.push(carouselFinding);
  }
  findings.push(...checkTextAntiPatterns(normalized));

  return { hasAntiPatterns: findings.length > 0, checkedCount: 7, findings };
}
