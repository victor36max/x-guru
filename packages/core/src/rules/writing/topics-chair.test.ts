import { describe, expect, it } from "vitest";
import {
  LIFE_INTERVIEW_PROMPT,
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  TOPIC_PILLAR_FALLBACK_PROMPTS,
  TURN_THE_CHAIR_EXAMPLES,
  buildTurnTheChairPrompt,
  checkOffPillarOpinion,
  detectChairDirection,
  validateTopicPillars,
} from "./index.js";

describe("Ch 6 — Life Interview & strict 3-topic pillar lock", () => {
  it("exports the verbatim Life Interview prompt and all 10 verbatim starter questions", () => {
    expect(LIFE_INTERVIEW_PROMPT).toBe(
      "Interview me. Ask one question at a time about my childhood, my jobs, my money mistakes, my family, what I believed at 20 and what I refuse to do now. When an answer sounds unusual, dig into it. Don't compliment me.",
    );
    expect(LIFE_INTERVIEW_STARTER_QUESTIONS).toHaveLength(10);
    expect(LIFE_INTERVIEW_STARTER_QUESTIONS[0]).toBe(
      "What did you pay too much for, and what did it teach you?",
    );
    expect(LIFE_INTERVIEW_STARTER_QUESTIONS[9]).toBe(
      "What would you tell yourself on the first day of this job, this marriage, this illness, this city?",
    );
    expect(TOPIC_PILLAR_FALLBACK_PROMPTS).toHaveLength(3);
  });

  it("enforces strict 1..3 topic pillar lock with duplicate and blank checks", () => {
    expect(validateTopicPillars([]).valid).toBe(false);
    expect(
      validateTopicPillars([{ label: "A" }, { label: "B" }, { label: "C" }, { label: "D" }]).valid,
    ).toBe(false);

    expect(validateTopicPillars([{ label: "Parenting" }]).warnings.length).toBe(1);
    expect(
      validateTopicPillars([{ label: "Parenting" }, { label: "Startups" }]).warnings.length,
    ).toBe(1);

    const three = validateTopicPillars([
      { label: "Parenting", category: "love" },
      { label: "Building in public", category: "money" },
      { label: "Everyday charts", category: "arguing" },
    ]);
    expect(three.valid).toBe(true);
    expect(three.isOptimalThree).toBe(true);

    const bad = validateTopicPillars([
      { label: "Startups" },
      { label: "startups" },
      { label: "  " },
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBe(2);
  });
});

describe("Ch 6 — Off-Pillar Opinion alert", () => {
  it("flags off-pillar opinions and passes grounded on-pillar stories", () => {
    const pillars = [
      { label: "Parenting", keywords: ["kids", "baby", "crib"] },
      { label: "Building software", keywords: ["startup", "founder", "code"] },
      { label: "Everyday charts", keywords: ["chart", "map", "table"] },
    ];

    expect(
      checkOffPillarOpinion("I think central banks and elections reshape macro rates.", pillars)
        .severity,
    ).toBe("high");
    expect(
      checkOffPillarOpinion("Last week I bought a vintage mechanical watch in Zurich.", pillars)
        .severity,
    ).toBe("warning");
    expect(
      checkOffPillarOpinion("I think startup ecosystems are overrated right now.", pillars)
        .severity,
    ).toBe("warning");

    const grounded = checkOffPillarOpinion(
      "After 4 kids, we stopped using a baby crib and saved our night sleep.",
      pillars,
    );
    expect(grounded.alert).toBe(false);
    expect(grounded.matchedPillars).toEqual(["Parenting"]);
  });
});

describe("Ch 6 — Short pillar tokens & whole-word matching", () => {
  it("supports 2-character pillars (AI, UX, ML) and prevents substring false matches", () => {
    const shortPillars = [
      { label: "AI" },
      { label: "UX", keywords: ["ML"] },
      { label: "Cars", keywords: ["car"] },
    ];

    const aiPost = checkOffPillarOpinion(
      "I built an AI workflow that saved 4 hours every week.",
      shortPillars,
    );
    expect(aiPost.matchesActivePillar).toBe(true);
    expect(aiPost.matchedPillars).toEqual(["AI"]);
    expect(aiPost.alert).toBe(false);

    const uxPost = checkOffPillarOpinion(
      "I tested a UX checkout flow with 12 tired buyers last week.",
      shortPillars,
    );
    expect(uxPost.matchedPillars).toEqual(["UX"]);
    expect(uxPost.alert).toBe(false);

    const careerNotCar = checkOffPillarOpinion(
      "I changed my career after 6 years in finance.",
      shortPillars,
    );
    expect(careerNotCar.matchesActivePillar).toBe(false);
    expect(careerNotCar.matchedPillars).toEqual([]);

    const paidNotAi = checkOffPillarOpinion(
      "I paid $40 for a wooden chair at a yard sale.",
      shortPillars,
    );
    expect(paidNotAi.matchesActivePillar).toBe(false);
    expect(paidNotAi.matchedPillars).toEqual([]);

    const actualCar = checkOffPillarOpinion(
      "My used car cost $400 to maintain this year.",
      shortPillars,
    );
    expect(actualCar.matchedPillars).toEqual(["Cars"]);
    expect(actualCar.alert).toBe(false);
  });
});

describe('Ch 7 — "Turn the Chair Around" detector & prompt builder', () => {
  it("exports all 6 reference pairs, exempts intros/milestones, and detects I/My openers", () => {
    expect(TURN_THE_CHAIR_EXAMPLES).toHaveLength(6);
    const prompt = buildTurnTheChairPrompt("What I learned living in 34 countries", "Travel");
    expect(prompt).toContain("Topic: Travel");
    expect(prompt).toContain("How cooked is your country?");

    expect(detectChairDirection("I'm 43\nSolo founder", { postKind: "intro" }).exempt).toBe(true);
    expect(detectChairDirection("First payout: $9,013", { postKind: "milestone" }).exempt).toBe(
      true,
    );

    const needsTurn = detectChairDirection(
      "What I learned living in 34 countries.\nI moved every year and saw how I adapted.",
    );
    expect(needsTurn.needsTurn).toBe(true);
    expect(needsTurn.firstLineOpenerMatch).toBe("What I learned");
    expect(needsTurn.rewritePrompt).not.toBeNull();

    const readerFirst = detectChairDirection("How cooked is your country?\nFind your flag.");
    expect(readerFirst.needsTurn).toBe(false);
  });
});
