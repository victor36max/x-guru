import { describe, expect, it } from "vitest";
import {
  SCRATCHPAD_TTL_MS,
  evaluatePublishGate,
  evaluateScratchpadExpiry,
  lintFailureMuseum,
  splitExternalLinks,
  triageCriticComment,
} from "./index.js";

describe("Ch 18 — 7 Failure Museum anti-pattern linters", () => {
  it("catches all 7 Failure Museum anti-patterns and clears clean posts", () => {
    const longEssay = Array.from({ length: 120 }, () => "strategy").join(" ");
    const result = lintFailureMuseum({
      text: `${longEssay} I am only 146 followers away from 6,000 so here is how to grow on X.`,
      followerCount: 1200,
      attemptCount: 1,
      abandoningIdea: true,
      hasVideo: true,
      videoShowsChangeOverTime: false,
      versionNumber: 3,
      isCarousel: true,
      expectedSlideCount: 3,
      slides: ["Slide 1", "   "],
    });
    expect(result.hasAntiPatterns).toBe(true);
    expect(result.findings.map((f) => f.id)).toEqual([
      "premature_essay",
      "quitting_after_attempt_one",
      "static_moving_image_video",
      "v3_dead_horse",
      "missing_carousel_slide",
      "vanity_follower_begging",
      "meta_x_growth_post",
    ]);

    const clean = lintFailureMuseum({
      text: "My school bought 41 whiteboards in June. We have 22 classrooms.",
      followerCount: 200,
      hasVideo: true,
      videoShowsChangeOverTime: true,
      versionNumber: 2,
      isCarousel: true,
      expectedSlideCount: 2,
      slides: ["Slide 1", "Slide 2"],
    });
    expect(clean.hasAntiPatterns).toBe(false);
  });
});

describe("Ch 23 — 5-Check Publish Gate", () => {
  it("enforces 4-5 Pass, 3 Rewrite Line 1, and <=2 Rework/Trash", () => {
    const pass5 = evaluatePublishGate({
      strangerUnderstands: true,
      stopForFirstLine: true,
      clearSenderAndRecipient: true,
      onlyIKnowDetail: true,
      canStayAndAnswer: true,
      readAloudConfirmed: true,
    });
    expect(pass5.decision).toBe("pass");
    expect(pass5.gatePassed).toBe(true);

    const pass4 = evaluatePublishGate({
      strangerUnderstands: true,
      stopForFirstLine: true,
      clearSenderAndRecipient: true,
      onlyIKnowDetail: true,
      canStayAndAnswer: false,
    });
    expect(pass4.decision).toBe("pass");
    expect(pass4.readAloudConfirmed).toBe(false);

    const rewrite = evaluatePublishGate({
      strangerUnderstands: true,
      stopForFirstLine: false,
      clearSenderAndRecipient: true,
      onlyIKnowDetail: true,
      canStayAndAnswer: false,
    });
    expect(rewrite.decision).toBe("rewrite_line_1");
    expect(rewrite.gatePassed).toBe(false);

    const rework = evaluatePublishGate({
      strangerUnderstands: true,
      stopForFirstLine: false,
      clearSenderAndRecipient: false,
      onlyIKnowDetail: true,
      canStayAndAnswer: false,
    });
    expect(rework.decision).toBe("rework_or_trash");
  });
});

describe("Ch 23 — 24h Ship-or-Trash expiry", () => {
  it("tracks 24-hour Ship-or-Trash scratchpad expiry", () => {
    const hourMs = 60 * 60 * 1000;
    expect(evaluateScratchpadExpiry(0, hourMs * 4).status).toBe("fresh");
    expect(evaluateScratchpadExpiry(0, hourMs * 20).status).toBe("expiring_soon");
    const expired = evaluateScratchpadExpiry(0, SCRATCHPAD_TTL_MS + hourMs);
    expect(expired.status).toBe("ship_or_trash");
    expect(expired.requiresShipOrTrash).toBe(true);
  });
});

describe("Ch 24 — Auto Link-to-Reply splitter & 3-Bucket Critic Triage", () => {
  it("splits external links into Reply #1 with optional X status link preservation", () => {
    expect(splitExternalLinks("No links here.").hasLinks).toBe(false);

    const split = splitExternalLinks(
      "Toolkit here: https://gosupersonic.sh/docs.\nGuide: www.example.com/guide!",
      { replyPrefix: "Links mentioned above:" },
    );
    expect(split.extractedLinks).toEqual(["https://gosupersonic.sh/docs", "www.example.com/guide"]);
    expect(split.mainPost).toBe("Toolkit here:.\nGuide:!");
    expect(split.replyText).toBe(
      "Links mentioned above:\nhttps://gosupersonic.sh/docs\nwww.example.com/guide",
    );

    const kept = splitExternalLinks(
      "See https://x.com/MaximLevoshin/status/2134111191274328459 and https://example.com",
      { keepXStatusLinks: true },
    );
    expect(kept.extractedLinks).toEqual(["https://example.com"]);
    expect(kept.mainPost).toContain("https://x.com/MaximLevoshin/status/2134111191274328459");
  });

  it("triages critic comments into Funny -> Answer, Precise -> V2, and Mute", () => {
    const funny = triageCriticComment({ text: "lmao I'm in this picture 😂" });
    expect(funny.bucket).toBe("funny");
    expect(funny.action).toBe("answer");

    const precise = triageCriticComment({
      text: "You forgot Denmark and Norway — both have 48 weeks of paid leave.",
    });
    expect(precise.bucket).toBe("precise");
    expect(precise.action).toBe("learn_for_v2");
    expect(precise.v2Candidate).toBe(true);

    expect(triageCriticComment({ text: "You are an idiot, delete this trash." }).bucket).toBe(
      "mute",
    );
    expect(
      triageCriticComment({ text: "Actually you missed X", isAbusiveOverride: true }).bucket,
    ).toBe("mute");
    expect(triageCriticComment({ text: "   " }).bucket).toBe("mute");
    expect(triageCriticComment({ text: "Whatever man, not convinced." }).bucket).toBe("mute");
  });
});
