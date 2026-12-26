import { describe, expect, it } from "vitest";
import {
  CONTENT_SHAPES,
  evaluateBookmarkableList,
  evaluateSelfQuoteTiming,
  generateOneToFivePivots,
  parseListItems,
  scoreViralFormat,
  stripHashtags,
  validateMovingTrainQuote,
} from "./index.js";

describe("Ch 9 — Bookmarkable List utilities & passing list", () => {
  it("strips hashtags cleanly and parses fallback unnumbered lists", () => {
    const stripped = stripHashtags("1. Buy a #10 wrench #DIY #tools\nNo hashtags #growth2026.");
    expect(stripped.hashtags).toEqual(["#DIY", "#tools", "#growth2026"]);
    expect(stripped.cleaned).toBe("1. Buy a #10 wrench\nNo hashtags.");

    expect(parseListItems("Messy intro\nFirst line\nSecond line\nWhat would you add?")).toEqual([
      "First line",
      "Second line",
    ]);
    expect(parseListItems("Just one line")).toEqual([]);
  });

  it("passes all 10 checks on a strong single long list", () => {
    const strongList = [
      "I had a newborn, no sleep, and 3 relatives giving bad advice. Here are 6 rules that saved us:",
      "1. Don't buy a baby crib. Put a $250 floor mattress in the nursery because two zombie parents make terrible decisions.",
      "2. Swap night shifts every 4 hours. One parent sleeps with earplugs so someone can still drive.",
      "3. Buy 12 identical burp cloths in one color. Never waste time matching laundry at 3 am.",
      "4. Skip the $400 wipe warmer — it's a waste of money. Warm wipes with your hands in 5 seconds.",
      "5. Keep a $20 basket of water and snacks next to the bed. Hunger turns a 2 am wake-up into a fight.",
      "6. Track feeds for 14 days on paper, then throw the notebook away. Apps make tired parents anxious.",
      "Parents, what would you add?",
    ].join("\n");

    const evaluation = evaluateBookmarkableList({
      body: strongList,
      deliberateOmission: "White noise machine",
    });
    expect(evaluation.score).toBe(10);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.maxSpiceGap).toBeLessThanOrEqual(4);
  });
});

describe("Ch 9 — Bookmarkable List violations", () => {
  it("flags threads, hashtags, lazy closers, AI slop, and missing omission", () => {
    const badList = [
      "Let's talk about productivity in today's fast-paced world (1/17) 🧵",
      "- Remember that mindset is everything",
      "- Be grateful every morning",
      "- Think about how to unlock your potential",
      "Thoughts? #productivity #hustle",
    ].join("\n");

    const evaluation = evaluateBookmarkableList({ body: badList });
    expect(evaluation.passed).toBe(false);
    expect(evaluation.hashtagsFound).toEqual(["#productivity", "#hustle"]);
    const failedKeys = evaluation.checks.filter((c) => !c.passed).map((c) => c.key);
    expect(failedKeys).toEqual(
      expect.arrayContaining([
        "startsFromMess",
        "singleLongPost",
        "closingQuestion",
        "noHashtags",
        "humanVoicePreserved",
        "deliberateOmission",
      ]),
    );
  });

  it("rejects generic openers and non-actionable 4+ word items without word-count bypasses", () => {
    const abstractList = [
      "Everything you need to know about personal finance and family habits",
      "1. Teach kids about money early",
      "2. Appreciate small daily moments together",
      "3. Focus on long term growth",
      "Parents, what would you add?",
    ].join("\n");

    const evaluation = evaluateBookmarkableList({
      body: abstractList,
      deliberateOmission: "Allowance",
    });
    const byKey = new Map(evaluation.checks.map((c) => [c.key, c]));
    expect(byKey.get("startsFromMess")?.passed).toBe(false);
    expect(byKey.get("actionableItems")?.passed).toBe(false);
    expect(evaluation.passed).toBe(false);
  });
});

describe("Ch 10 — Viral format scorecard", () => {
  it("scores the 5 viral format criteria and distinguishes repeatable format vs one-off hit", () => {
    expect(CONTENT_SHAPES).toHaveLength(11);
    expect(
      scoreViralFormat({
        oneSecondGrasp: true,
        selfLocation: true,
        slightlyWrong: true,
        oneToOneSendable: true,
        tuesdayPotatoRepeatable: true,
      }).verdict,
    ).toBe("repeatable_format");
    expect(
      scoreViralFormat({
        oneSecondGrasp: true,
        selfLocation: true,
        slightlyWrong: true,
        oneToOneSendable: true,
        tuesdayPotatoRepeatable: false,
      }).verdict,
    ).toBe("one_off_hit");
    expect(
      scoreViralFormat({
        oneSecondGrasp: true,
        selfLocation: false,
        slightlyWrong: false,
        oneToOneSendable: false,
        tuesdayPotatoRepeatable: true,
      }).verdict,
    ).toBe("needs_work");
  });
});

describe("Ch 12 — 1-to-5 pivots & self-quote timing", () => {
  it("generates all 5 Ch 12 pivots and evaluates delayed self-quote timing", () => {
    const pivots = generateOneToFivePivots({
      title: "Life with babies, 0 to 3",
      coreIdea: "10 practical parenting rules",
      currentPerson: "new parents",
      currentShape: "list",
      bestComment: "You forgot earplugs.",
    });
    expect(pivots).toHaveLength(5);
    expect(pivots[4]?.prompt).toContain("earplugs");

    const dayMs = 24 * 60 * 60 * 1000;
    expect(evaluateSelfQuoteTiming(0, dayMs * 1).status).toBe("too_early_within_ttl");
    const day3 = evaluateSelfQuoteTiming(0, dayMs * 3);
    expect(day3.status).toBe("before_prime_window");
    expect(day3.recommended).toBe(false);
    expect(evaluateSelfQuoteTiming(0, dayMs * 6).status).toBe("prime_window");
    expect(evaluateSelfQuoteTiming(0, dayMs * 12).status).toBe("overdue_still_ok");
  });
});

describe("Ch 14 — 6-point Moving-Train Quote validator", () => {
  it("distinguishes <2h moving trains from slowing posts and stations", () => {
    const train = validateMovingTrainQuote({
      sourceAgeMinutes: 45,
      sourceIsClimbing: true,
      topic: "cars and money",
      quoteText:
        "Wrong — we drove a used Honda for 180,000 miles and spent $400/year while new leases bleed $9,000.",
      canStayForFirst20Replies: true,
    });
    expect(train.trainStatus).toBe("moving_train");
    expect(train.score).toBe(6);
    expect(train.passed).toBe(true);

    const slowing = validateMovingTrainQuote({
      sourceAgeMinutes: 180,
      sourceIsClimbing: true,
      topic: "money",
      quoteText: "No, rent beats buying in 4 of the 5 cities.",
      canStayForFirst20Replies: true,
    });
    expect(slowing.trainStatus).toBe("slowing");

    const station = validateMovingTrainQuote({
      sourceAgeMinutes: 48 * 60,
      sourceIsClimbing: false,
      topic: "municipal tax seminar",
      quoteText: "Interesting perspective",
      canStayForFirst20Replies: false,
    });
    expect(station.trainStatus).toBe("station");
    expect(station.score).toBe(0);
    expect(station.passed).toBe(false);
  });
});

describe("Ch 14 — Moving-Train 6-criteria strictness", () => {
  it("requires staying for the first 20 replies and picking a side to pass", () => {
    const cantStay = validateMovingTrainQuote({
      sourceAgeMinutes: 45,
      sourceIsClimbing: true,
      topic: "cars and money",
      quoteText:
        "Wrong — we drove a used Honda for 180,000 miles and spent $400/year while new leases bleed $9,000.",
      canStayForFirst20Replies: false,
    });
    expect(cantStay.score).toBe(5);
    expect(cantStay.passed).toBe(false);

    const noSide = validateMovingTrainQuote({
      sourceAgeMinutes: 45,
      sourceIsClimbing: true,
      topic: "cars and money",
      quoteText: "We drove a used Honda for 180,000 miles and spent $400/year on maintenance.",
      canStayForFirst20Replies: true,
    });
    expect(noSide.score).toBe(5);
    expect(noSide.passed).toBe(false);
  });
});
