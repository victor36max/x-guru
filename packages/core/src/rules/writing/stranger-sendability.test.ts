import { describe, expect, it } from "vitest";
import {
  auditStrangerPosts,
  classifyStrangerPost,
  lintInsiderOpeners,
  parseSendabilitySentence,
  validateSendability,
} from "./index.js";

describe("Ch 1 — Insider Opener linter", () => {
  it("flags classic insider openers, assumed context, and undefined acronyms", () => {
    const result = lintInsiderOpeners(
      "Excited to share that our GTM team hit new OKR targets after today's announcement.",
    );
    expect(result.hasIssues).toBe(true);
    expect(result.findings.some((f) => f.code === "INSIDER_OPENER")).toBe(true);
    expect(result.findings.some((f) => f.code === "ASSUMED_CONTEXT")).toBe(true);
    expect(result.undefinedAcronyms).toEqual(["GTM", "OKR"]);
  });

  it("flags Big news, Thoughts on, We just closed, and empty posts", () => {
    expect(lintInsiderOpeners("Big news coming soon.").hasIssues).toBe(true);
    expect(lintInsiderOpeners("Thoughts on today's announcement.").hasIssues).toBe(true);
    expect(lintInsiderOpeners("We've just closed our round.").hasIssues).toBe(true);
    const empty = lintInsiderOpeners("   ");
    expect(empty.findings[0]?.code).toBe("EMPTY_POST");
  });

  it("allows inline-defined, universal, and custom known acronyms", () => {
    const inline = lintInsiderOpeners("Annual recurring revenue (ARR) hit $40k in the US.");
    expect(inline.undefinedAcronyms).toEqual([]);
    expect(inline.hasIssues).toBe(false);

    const custom = lintInsiderOpeners("Fixed our SQLite WAL lock in 12 minutes.", {
      knownAcronyms: ["WAL"],
    });
    expect(custom.undefinedAcronyms).toEqual([]);

    const shouting = lintInsiderOpeners("DON'T BUY A BABY CRIB FOR YOUR NEWBORN");
    expect(shouting.undefinedAcronyms).toEqual([]);
  });
});

describe("Ch 1 — Stranger S/F classification & batch audit", () => {
  it("classifies cold-reader stranger posts as S and insider posts as F", () => {
    const stranger = classifyStrangerPost(
      "Don't buy a baby crib.\nGet the biggest mattress you can fit on the floor for $250 and save your sleep.",
    );
    expect(stranger.grade).toBe("S");
    expect(stranger.strangerSignals.length).toBeGreaterThanOrEqual(2);

    const friend = classifyStrangerPost(
      "Excited to share our GTM ARR update as promised yesterday.",
    );
    expect(friend.grade).toBe("F");
    expect(classifyStrangerPost("").grade).toBe("F");
  });

  it("audits batches of posts and handles empty batches", () => {
    expect(auditStrangerPosts([]).strangerRatio).toBe(0);

    const audit = auditStrangerPosts([
      "My school bought 41 whiteboards in June. We have 22 classrooms. What did your office buy?",
      "Excited to share big news about our roadmap!",
      "Products under $250 that genuinely improve your life every morning.",
      "Big news coming soon from the team.",
    ]);
    expect(audit.total).toBe(4);
    expect(audit.strangerCount).toBe(2);
    expect(audit.friendCount).toBe(2);
    expect(audit.strangerRatio).toBe(0.5);
  });
});

describe("Ch 3 — Mandatory sendability validator", () => {
  it("accepts concrete recipient and concrete trigger", () => {
    const result = validateSendability({
      recipient: "her husband",
      reason: "he does exactly that every single Sunday",
    });
    expect(result.valid).toBe(true);
    expect(result.specificityScore).toBe(6);
    expect(result.formattedSentence).toBe(
      "Someone will send this to her husband because he does exactly that every single Sunday.",
    );
  });

  it("rejects vague abstractions, empty fields, and brief reasons", () => {
    const vague = validateSendability({
      recipient: "people in my industry",
      reason: "they will find this insightful",
    });
    expect(vague.valid).toBe(false);
    expect(vague.issues.map((issue) => issue.code)).toEqual(["VAGUE_RECIPIENT", "VAGUE_REASON"]);

    const short = validateSendability({ recipient: "", reason: "too short" });
    expect(short.issues.map((issue) => issue.code)).toEqual([
      "MISSING_RECIPIENT",
      "REASON_TOO_SHORT",
    ]);

    const missingReason = validateSendability({ recipient: "a nurse", reason: "  " });
    expect(missingReason.issues[0]?.code).toBe("MISSING_REASON");
    expect(missingReason.formattedSentence).toContain("because ___");
  });

  it("parses full sendability sentences", () => {
    expect(
      parseSendabilitySentence(
        "Someone will send this to her husband because he does exactly that.",
      ),
    ).toEqual({ recipient: "her husband", reason: "he does exactly that" });
    expect(parseSendabilitySentence("Not matching format")).toBeNull();
  });
});
