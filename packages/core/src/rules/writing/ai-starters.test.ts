import { describe, expect, it } from "vitest";
import {
  AI_PROMPT_TEMPLATES,
  HITL_RULE_TEXT,
  POST_STARTERS,
  STARTERS_CALIBRATION_NOTE,
  buildAttackingHookPrompt,
  buildFindingAnglePrompt,
  buildFindingArgumentPrompt,
  buildReadingNumbersPrompt,
  detectAiSlop,
  extractNumericClaims,
  fillPostStarter,
  getAiPromptTemplate,
  getPostStarterById,
  getPostStartersByCategory,
  getStarterTestingProgress,
} from "./index.js";

describe("Ch 16 — 4 Verbatim AI prompt builders", () => {
  it("contains all 4 verbatim Ch 16 prompts and injects context cleanly", () => {
    expect(HITL_RULE_TEXT).toBe("No robot posts for me, and no robot replies for me.");
    expect(AI_PROMPT_TEMPLATES).toHaveLength(4);
    expect(getAiPromptTemplate("finding_argument").verbatimPrompt).toBe(
      "Here are 20 popular posts in my topic and the replies under them. What do people keep fighting about? Give me five disagreements, with both sides in one sentence each.",
    );
    expect(getAiPromptTemplate("finding_angle").verbatimPrompt).toBe(
      "Here's the transcript of my interview about my life, and here are the popular opinions in my topic. Where does my personal experience contradict what everyone is saying?",
    );
    expect(getAiPromptTemplate("attacking_hook").verbatimPrompt).toBe(
      "Here's my first line. Give me ten reasons a tired stranger would scroll past it. Be rude.",
    );
    expect(getAiPromptTemplate("reading_numbers").verbatimPrompt).toBe(
      "Here are my last 100 posts with views, bookmarks and follows. What do the top ten have in common that the bottom fifty don't? Tell me what you're unsure about.",
    );
  });

  it("appends structured context sections when provided", () => {
    expect(buildFindingArgumentPrompt([])).toBe(
      getAiPromptTemplate("finding_argument").verbatimPrompt,
    );
    expect(buildFindingArgumentPrompt(["Post A", "Post B"])).toContain("1. Post A\n2. Post B");

    const angle = buildFindingAnglePrompt("I moved 4 times.", ["Remote work is dead"]);
    expect(angle).toContain("I moved 4 times.");
    expect(angle).toContain("- Remote work is dead");

    expect(buildAttackingHookPrompt("")).toBe(getAiPromptTemplate("attacking_hook").verbatimPrompt);
    expect(buildAttackingHookPrompt("Don't buy a baby crib.")).toContain("Don't buy a baby crib.");

    expect(buildReadingNumbersPrompt([])).toBe(
      getAiPromptTemplate("reading_numbers").verbatimPrompt,
    );
    const numbers = buildReadingNumbersPrompt([
      { text: "How cooked is your country?", views: 2_800_000, bookmarks: 8_246, follows: 1_200 },
    ]);
    expect(numbers).toContain("views=2800000, bookmarks=8246, follows=1200");
  });
});

describe("Ch 16 — AI-slop detector", () => {
  it("detects AI-slop phrases, contrast templates, rocket tells, and paraphrase echoes", () => {
    expect(detectAiSlop("").severity).toBe("clean");
    expect(detectAiSlop("My school bought 41 whiteboards in June.").isSlop).toBe(false);

    const fullSlop = detectAiSlop(
      "In today's fast-paced world, let's dive into a game-changer. It's not just software — it's a paradigm shift — built for scale — designed to unlock your potential ✅🔹👉🚀",
    );
    expect(fullSlop.isSlop).toBe(true);
    expect(fullSlop.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining([
        "SLOP_PHRASE",
        "CONTRAST_TEMPLATE",
        "ROBOT_ROCKET_EMOJI",
        "EXCESS_EM_DASH",
        "EMOJI_BULLET_SPAM",
      ]),
    );

    const echo = detectAiSlop(
      "Posting smaller stories every morning consistently builds audience trust faster than essays 🚀",
      {
        parentPostText:
          "Posting smaller stories every morning consistently builds audience trust much faster than long essays.",
      },
    );
    expect(echo.findings.some((f) => f.code === "PARAPHRASE_ECHO")).toBe(true);
  });
});

describe("Ch 16 — Pre-Publish Numeric QA extractor", () => {
  it("extracts every number, currency, percentage, date, multiplier, and label", () => {
    const qa = extractNumericClaims(
      "On Dec 19, 2026, V2 earned $16,127.90 (up +21%, 4x higher) across 1,722 posts and Day 46 US: 136,749 followers.",
    );
    expect(qa.requiresVerification).toBe(true);
    expect(qa.countsByKind.currency).toBe(1);
    expect(qa.countsByKind.percentage).toBe(1);
    expect(qa.countsByKind.multiplier_or_ratio).toBe(1);
    expect(qa.claims.map((claim) => claim.raw)).toEqual(
      expect.arrayContaining(["Dec 19, 2026", "$16,127.90", "+21%", "4x", "V2", "Day 46"]),
    );

    expect(extractNumericClaims("Write plainly to a stranger.").requiresVerification).toBe(false);

    const uncommad = extractNumericClaims(
      "We spent $2500 on repairs, saved $10000 in rent, and billed €15000.50 this quarter.",
    );
    expect(uncommad.countsByKind.currency).toBe(3);
    expect(uncommad.countsByKind.quantity).toBe(0);
    expect(uncommad.claims.map((claim) => claim.raw)).toEqual(["$2500", "$10000", "€15000.50"]);
  });
});

describe("Ch 21 — All 40 verbatim post starters", () => {
  it("exposes exactly 40 verbatim starters across 4 categories and tracks progress", () => {
    expect(POST_STARTERS).toHaveLength(40);
    expect(getPostStartersByCategory("from_your_life")).toHaveLength(10);
    expect(getPostStartersByCategory("from_your_work")).toHaveLength(10);
    expect(getPostStartersByCategory("about_them")).toHaveLength(10);
    expect(getPostStartersByCategory("to_start_an_argument")).toHaveLength(10);
    expect(STARTERS_CALIBRATION_NOTE).toBe(
      "Thirty of them will do nothing. You know the math by now.",
    );

    expect(getPostStarterById("life-01")?.text).toBe(
      "The most expensive thing I ever learned for free:",
    );
    expect(getPostStarterById("arg-10")?.text).toBe("Change my mind:");
    expect(getPostStarterById("missing-id")).toBeNull();
    expect(fillPostStarter("life-07", ["13", "building startups"])).toBe(
      "Things I learned after 13 years of building startups.",
    );
    expect(fillPostStarter("life-07", ["", "building startups"])).toBe(
      "Things I learned after ___ years of building startups.",
    );
    expect(fillPostStarter("arg-08", ["   ", "sleep"])).toBe(
      "Choose one: ___ or sleep . You can't have both.",
    );
    expect(() => fillPostStarter("nope", ["x"])).toThrow("Unknown post starter");

    const progress = getStarterTestingProgress(["life-01", "life-01", "work-05", "invalid-id"]);
    expect(progress.testedCount).toBe(2);
    expect(progress.remainingCount).toBe(38);
  });
});
