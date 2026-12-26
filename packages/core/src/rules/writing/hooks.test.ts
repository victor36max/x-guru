import { describe, expect, it } from "vitest";
import {
  FIVE_LINE_HOOK_SLOTS,
  HOOK_ARCHETYPES,
  NOT_INTERESTED_WEIGHT,
  checkDishwasherClarity,
  checkHookPayoff,
  detectUnimpressedPersonMilestone,
  evaluateFiveLineHooks,
  fillHookFrame,
  getHookArchetype,
} from "./index.js";

describe("Ch 8 — 8 hook archetypes & 5-line hook lab", () => {
  it("exposes all 8 hook archetypes with exact frames and fills blanks", () => {
    expect(HOOK_ARCHETYPES).toHaveLength(8);
    expect(getHookArchetype("uncomfortable_number").frame).toBe(
      "It took me ___ to ___ and ___ to ___.",
    );
    expect(
      fillHookFrame("uncomfortable_number", [
        "13 years",
        "get 100 followers",
        "1 day",
        "get 44,000",
      ]),
    ).toBe("It took me 13 years to get 100 followers and 1 day to get 44,000.");
    expect(fillHookFrame("mirror_question", ["cooked", "wife"])).toBe("How cooked is your wife?");
    expect(fillHookFrame("mirror_question", ["", "wife"])).toBe("How ___ is your wife?");
    expect(
      fillHookFrame("uncomfortable_number", ["", "get 100 followers", "   ", "get 44,000"]),
    ).toBe("It took me ___ to get 100 followers and ___ to get 44,000.");
  });

  it("tracks 5-line slot metadata (#1-2 clichés, #3 too clever, #4-5 voice)", () => {
    expect(FIVE_LINE_HOOK_SLOTS.map((s) => s.stage)).toEqual([
      "cliche",
      "cliche",
      "too_clever",
      "voice",
      "voice",
    ]);

    const incomplete = evaluateFiveLineHooks(["Line one", "Line one", ""], 1);
    expect(incomplete.complete).toBe(false);
    expect(incomplete.duplicateSlots).toEqual([2]);
    expect(incomplete.selectedStage).toBe("cliche");
    expect(incomplete.warnings.length).toBe(3);

    const complete = evaluateFiveLineHooks(
      ["A", "B", "C", "D", "My school bought 41 whiteboards in June. We have 22 classrooms."],
      5,
    );
    expect(complete.complete).toBe(true);
    expect(complete.selectedStage).toBe("voice");
    expect(complete.warnings).toEqual([]);
  });
});

describe("Ch 8 — Dishwasher clarity & Line-1/Line-2 payoff", () => {
  it("checks Dishwasher clarity and mobile fold safety", () => {
    expect(checkDishwasherClarity("").passed).toBe(false);
    const clear = checkDishwasherClarity("Don't buy a baby crib.");
    expect(clear.passed).toBe(true);
    expect(clear.mobileFoldSafe).toBe(true);

    const muddy = checkDishwasherClarity(
      "Leveraging synergistic holistic methodologies (with architectural deliverables; granular stakeholder optimization) across enterprise monetization ecosystems transforms every organization's operationalize bandwidth.",
    );
    expect(muddy.passed).toBe(false);
    expect(muddy.jargonHits.length).toBeGreaterThanOrEqual(3);
  });

  it("checks Line-1 / Line-2 payoff and flags bait-and-switch (-61.8 risk)", () => {
    expect(NOT_INTERESTED_WEIGHT).toBe(-61.8);
    expect(checkHookPayoff("", "Anything").passed).toBe(false);
    expect(checkHookPayoff("Don't buy a baby crib.", "").baitAndSwitchRisk).toBe(true);

    const paidOff = checkHookPayoff(
      "Don't buy a baby crib.",
      "Get the biggest mattress you can fit on the floor and keep a separate safe sleep space for infants.",
    );
    expect(paidOff.passed).toBe(true);

    const bait = checkHookPayoff(
      "Stop paying for college right now.",
      "Just kidding, everyone's journey is different and we can all agree both are fine.",
    );
    expect(bait.passed).toBe(false);
    expect(bait.baitAndSwitchRisk).toBe(true);
    expect(checkHookPayoff("My school bought 41 whiteboards.", "Nice weather.").passed).toBe(false);
  });
});

describe("Ch 8 — Unimpressed-Person milestone detector", () => {
  it("detects milestone posts missing an unimpressed person reaction", () => {
    const raw = detectUnimpressedPersonMilestone(
      "My first-ever X payout: $9,013. Here are 5 lessons on consistency.",
    );
    expect(raw.isMilestone).toBe(true);
    expect(raw.needsUnimpressedPersonReframe).toBe(true);

    const reframed = detectUnimpressedPersonMilestone(
      "Today, my kids finally believe I have a real job after my first-ever X payout of $9,013.",
    );
    expect(reframed.needsUnimpressedPersonReframe).toBe(false);
    expect(detectUnimpressedPersonMilestone("Coffee tastes better outdoors.").isMilestone).toBe(
      false,
    );
    expect(
      detectUnimpressedPersonMilestone("Products under $250 that genuinely improve your life")
        .isMilestone,
    ).toBe(false);
    expect(detectUnimpressedPersonMilestone("Don't buy a $400 wipe warmer.").isMilestone).toBe(
      false,
    );

    const salesMilestone = detectUnimpressedPersonMilestone(
      "Crossed $2500 in monthly sales this week.",
    );
    expect(salesMilestone.isMilestone).toBe(true);
    expect(salesMilestone.needsUnimpressedPersonReframe).toBe(true);

    const mrrMilestone = detectUnimpressedPersonMilestone("Hit $10000 MRR after 9 months.");
    expect(mrrMilestone.isMilestone).toBe(true);
    expect(mrrMilestone.needsUnimpressedPersonReframe).toBe(true);
  });
});
