import { describe, expect, it } from "vitest";
import {
  INTRO_TIMER_DURATION_SEC,
  advanceIntroTimer,
  createIntroTimerState,
  evaluateProfileMatch,
  formatTimerSeconds,
  lintProfileBio,
  parseFourLineIntro,
  validateFourLineIntro,
} from "./index.js";

describe("Ch 4 — 4-Line Intro slot validator", () => {
  it("validates a strong 4-line intro with number, two-word role, splinter, and specific audience", () => {
    const parsed = parseFourLineIntro(
      [
        "I'm 22",
        "Accounting student",
        "Tracking every dollar I spend for a year, in public, including the stupid ones",
        "Looking to connect with people who are bad with money",
      ].join("\n\n"),
    );
    const result = validateFourLineIntro(parsed);
    expect(result.valid).toBe(true);
    expect(result.hasSplinter).toBe(true);
    expect(result.line2WordCount).toBe(2);
    expect(result.detectedCliches).toEqual([]);
    expect(result.slots.every((slot) => slot.status === "pass")).toBe(true);
  });

  it("flags missing number, wrong role length, bio clichés, and vague audience", () => {
    const invalid = validateFourLineIntro({
      line1:
        "I am a builder who loves making cool software products every single day of the year without stopping",
      line2: "Senior Staff Product Engineering Lead",
      line3: "Passionate about the future of learning and empowering people",
      line4: "Looking for everyone and like-minded people",
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.hasSplinter).toBe(false);
    expect(invalid.detectedCliches).toContain("passionate about");
    expect(invalid.slots.every((slot) => slot.status === "fail")).toBe(true);
  });

  it("warns on 3-word role, missing splinter without clichés, and weak Line 4", () => {
    const warned = validateFourLineIntro({
      line1: "I'm 61",
      line2: "Retired bus driver",
      line3: "Building oak chairs in my garage",
      line4: "Woodworkers only",
    });
    expect(warned.valid).toBe(true);
    expect(warned.slots[1].status).toBe("warn");
    expect(warned.slots[2].status).toBe("warn");
    expect(warned.slots[3].status).toBe("warn");
    expect(validateFourLineIntro({ line1: "", line2: "", line3: "", line4: "" }).valid).toBe(false);
  });
});

describe("Ch 4 — 10:00 Intro timer", () => {
  it("tracks the deterministic 10:00 timer through idle -> running -> warning -> locked", () => {
    expect(formatTimerSeconds(600)).toBe("10:00");
    expect(formatTimerSeconds(-5)).toBe("00:00");

    const idle = createIntroTimerState(0);
    expect(idle.phase).toBe("idle");
    expect(idle.durationSec).toBe(INTRO_TIMER_DURATION_SEC);

    const running = advanceIntroTimer(idle, 240);
    expect(running.phase).toBe("running");
    expect(running.formattedRemaining).toBe("06:00");

    const warning = advanceIntroTimer(running, 260);
    expect(warning.phase).toBe("warning");
    expect(warning.formattedRemaining).toBe("01:40");

    const locked = advanceIntroTimer(warning, 200);
    expect(locked.phase).toBe("locked");
    expect(locked.isLocked).toBe(true);
    expect(locked.formattedRemaining).toBe("00:00");
  });
});

describe("Ch 4 — 2-Second Profile Match checklist", () => {
  it("evaluates profile match and flags insider-only bios", () => {
    const strong = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "Daily charts and stories about building in public so you avoid my mistakes.",
    });
    expect(strong.passed).toBe(true);
    expect(strong.score).toBe(4);

    const insider = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: false,
      topFivePostsMatch: false,
      bioText: "Staff Engineer ex-FAANG | VP of Platform",
    });
    expect(insider.passed).toBe(false);
    expect(insider.score).toBe(1);
    expect(insider.bioLint?.hasInsiderTitleOnly).toBe(true);
    expect(insider.bioLint?.hasCorporateTitle).toBe(true);
  });
});

describe("Ch 4 — Profile bio corporate title & reader-benefit enforcement", () => {
  it("fails corporate titles with benefit words and empty or no-benefit bios", () => {
    const mixedCorporate = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "VP of Platform. Sharing daily charts.",
    });
    expect(mixedCorporate.passed).toBe(false);
    expect(mixedCorporate.score).toBe(3);
    expect(mixedCorporate.bioLint?.hasCorporateTitle).toBe(true);
    expect(mixedCorporate.bioLint?.hasReaderBenefit).toBe(true);
    expect(mixedCorporate.bioLint?.issues.length).toBe(1);

    const emptyBio = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "",
    });
    expect(emptyBio.passed).toBe(false);
    expect(emptyBio.score).toBe(3);

    const noBenefitBio = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "Just a guy in Austin.",
    });
    expect(noBenefitBio.passed).toBe(false);
    expect(noBenefitBio.score).toBe(3);

    expect(lintProfileBio("").issues.length).toBe(1);
    expect(lintProfileBio("Just a guy in Austin.").hasReaderBenefit).toBe(false);
  });
});
