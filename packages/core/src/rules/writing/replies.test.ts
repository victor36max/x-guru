import { describe, expect, it } from "vitest";
import {
  MUTUAL_REPLY_MULTIPLIER,
  OPEN_DOOR_QUESTIONS,
  REPLY_CAP_HARD_LIMIT,
  REPLY_CAP_WARNING,
  REPLY_SCAFFOLDS,
  REPLY_WEIGHT_MUTUAL,
  REPLY_WEIGHT_ORDINARY,
  STRANGER_ROOM_STEPS,
  checkReplyPace,
  detectReplyScaffold,
  evaluateReplyCap,
  getReplyScaffold,
  lintReply,
  rankReplyTargets,
  scoreReplyPriority,
} from "./index.js";

describe("Ch 5 — Reply cap & anti-burst pace", () => {
  it("enforces <80/day cap with amber at 65 and friction lock at 80", () => {
    const ok = evaluateReplyCap(64);
    expect(ok.status).toBe("ok");
    expect(ok.remaining).toBe(16);

    const amber = evaluateReplyCap(REPLY_CAP_WARNING);
    expect(amber.status).toBe("amber");
    expect(amber.frictionRequired).toBe(false);

    const friction = evaluateReplyCap(REPLY_CAP_HARD_LIMIT);
    expect(friction.status).toBe("friction");
    expect(friction.frictionRequired).toBe(true);
    expect(evaluateReplyCap(120).remaining).toBe(0);
  });

  it("detects too-fast and burst reply pacing deterministically", () => {
    const now = 1_000_000;
    expect(checkReplyPace([], now).status).toBe("ok");
    expect(checkReplyPace([now - 60_000], now).status).toBe("ok");

    const tooFast = checkReplyPace([now - 5_000], now);
    expect(tooFast.status).toBe("too_fast");
    expect(tooFast.cooldownMs).toBe(15_000);

    const burst = checkReplyPace(
      [now - 90_000, now - 70_000, now - 50_000, now - 35_000, now - 25_000],
      now,
    );
    expect(burst.status).toBe("burst");
    expect(burst.repliesInWindow).toBe(5);
  });
});

describe("Ch 5 & Ch 15 — Reply scaffolds & anti-slop / Receptionist linter", () => {
  it("exposes all 5 scaffolds, open-door questions, and 4 stranger-room steps", () => {
    expect(REPLY_SCAFFOLDS).toHaveLength(5);
    expect(OPEN_DOOR_QUESTIONS).toHaveLength(4);
    expect(STRANGER_ROOM_STEPS).toHaveLength(4);
    expect(getReplyScaffold("number").name).toBe("The number");
    expect(detectReplyScaffold("")).toBeNull();
    expect(detectReplyScaffold("What did you do in the first week?")).toBe("question");
    expect(
      detectReplyScaffold("True for a first child. By the fourth one you lose the manual."),
    ).toBe("exception");
    expect(
      detectReplyScaffold("My father did exactly that and the neighbors still talk about it."),
    ).toBe("one_line_story");
    expect(detectReplyScaffold("We cut returns by 33% in 6 months.")).toBe("number");
    expect(detectReplyScaffold("Totally depends on the neighborhood coffee shop.")).toBeNull();
  });

  it("lints anti-slop, Receptionist replies, robot rockets, and short replies", () => {
    expect(lintReply("  ").findings[0]?.code).toBe("EMPTY_REPLY");
    expect(lintReply("great post, bro").isSlop).toBe(true);
    expect(lintReply("🔥🔥💯").isSlop).toBe(true);
    expect(lintReply("Thanks so much!").isReceptionist).toBe(true);

    const rocket = lintReply("This really highlights how consistency compounds over time 🚀");
    expect(rocket.findings.some((f) => f.code === "ROBOT_ROCKET_CLICHE")).toBe(true);
    expect(lintReply("Fair point.").findings.some((f) => f.code === "NOT_STANDALONE")).toBe(true);

    const openDoor = lintReply("Why?");
    expect(openDoor.passed).toBe(true);
    expect(openDoor.hasOpenDoorQuestion).toBe(true);
  });
});

describe("Ch 15 — 4x mutual priority scoring", () => {
  it("scores mutual replies at 4x weight (20 vs 5) and ranks reply queues deterministically", () => {
    expect(REPLY_WEIGHT_ORDINARY).toBe(5);
    expect(REPLY_WEIGHT_MUTUAL).toBe(20);
    expect(MUTUAL_REPLY_MULTIPLIER).toBe(4);

    const mutual = scoreReplyPriority({
      id: "r1",
      handle: "@alice",
      isMutual: true,
      isWithinAuditionWindow: true,
      askedQuestion: true,
      isRecurringRegular: true,
      ageMinutes: 10,
    });
    expect(mutual.baseWeight).toBe(20);
    expect(mutual.priorityScore).toBe(45);

    const ranked = rankReplyTargets([
      { id: "c", handle: "@c", isMutual: false, ageMinutes: 5 },
      { id: "a", handle: "@a", isMutual: true, ageMinutes: 40 },
      { id: "b", handle: "@b", isMutual: true, ageMinutes: 15 },
      { id: "d", handle: "@d", isMutual: false, ageMinutes: 5 },
    ]);
    expect(ranked.map((item) => item.id)).toEqual(["b", "a", "c", "d"]);
  });
});
