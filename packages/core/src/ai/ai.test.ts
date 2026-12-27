import { afterEach, describe, expect, it } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  LIFE_INTERVIEW_VERBATIM_PROMPT,
  buildContextInjectedAiPrompt,
  buildLifeInterviewPrompt,
  cleanBilingualText,
  cleanRoughNoteToPlainEnglish,
  computeWordDiff,
  mineV2Comments,
} from "./index.js";

const dbHarness = createTestDbHarness("xguru-ai-test-");

afterEach(() => {
  dbHarness.cleanup();
});

describe("Bilingual offline cleaner & word diff", () => {
  it("computes word diffs and strips AI slop while preserving human markers", () => {
    const diff = computeWordDiff(
      "In today's fast-paced world we build fast tools",
      "We build concrete tools",
    );
    expect(diff.map((s) => s.kind)).toContain("removed");
    expect(diff.map((s) => s.kind)).toContain("added");

    const raw =
      "in today's fast-paced world, let's dive into why i paid $400 for a shitty chair — honestly, 很好用 #growth 🚀";
    const res = cleanRoughNoteToPlainEnglish(raw, { sourceLanguage: "zh-en" });
    expect(res).toMatchObject({ mode: "deterministic_offline", detectedNonAscii: true });
    expect(res.cleanedText).toContain("$400");
    expect(res.cleanedText).not.toContain("#growth");
    expect(res.untranslatedSegments).toContain("很好用");
    expect(res.slopAudit.isSlop).toBe(false);

    const direct = cleanBilingualText({ rawText: "i built a tool #coding" });
    expect(direct.mode).toBe("deterministic_offline");
    expect(direct.cleanedText).toBe("I built a tool");
  });
});

describe("Ch 6 Life Interview prompt builder", () => {
  it("builds Ch 6 verbatim prompt with all 10 starter questions (text-only)", () => {
    expect(LIFE_INTERVIEW_STARTER_QUESTIONS).toHaveLength(10);
    expect(LIFE_INTERVIEW_VERBATIM_PROMPT).toContain("Don't compliment me.");
    const pack = buildLifeInterviewPrompt({
      topicPillars: ["SQLite"],
      starterQuestionIndex: 2,
      sourceLanguage: "zh-en",
    });
    expect(pack.systemPrompt).toContain("Text-only interview");
    expect(pack.userPrompt).toContain("What does everyone in your job know");
  });
});

describe("Ch 16 4 Verbatim Prompts", () => {
  it("injects real SQLite context into all 4 prompts", () => {
    const handle = dbHarness.createTestDb();
    handle.repos.profile.setTopicPillars([{ slot: 1, label: "Local-first", category: "money" }]);
    handle.repos.vault.createStory({
      title: "SQLite",
      rawNote: "1 file",
      sharpDetail: "Cut AWS bill from $480 to $12/mo",
      onlyIKnowFact: "WAL busy_timeout=5000",
    });
    const post = handle.repos.posts.createScratchPost({ body: "Replaced 6 services with SQLite." });
    handle.repos.posts.publishPost(post.id);
    handle.repos.posts.updatePostMetrics(post.id, {
      views: 4500,
      bookmarks: 90,
      followsAttributed: 14,
    });

    expect(
      buildContextInjectedAiPrompt(handle, "finding_argument", {
        popularPostsAndReplies: ["A vs B"],
      }).promptText,
    ).toContain("five disagreements");
    expect(
      buildContextInjectedAiPrompt(handle, "finding_angle", { popularOpinions: ["Use K8s"] })
        .promptText,
    ).toContain("$480 to $12/mo");
    expect(
      buildContextInjectedAiPrompt(handle, "attacking_hook", { firstLine: "Big news" }).promptText,
    ).toContain("Be rude.");
    expect(buildContextInjectedAiPrompt(handle, "reading_numbers").promptText).toContain(
      "views=4500, bookmarks=90, follows=14",
    );
  });
});

describe("Ch 11 V2 Comment Miner", () => {
  it("mines V2 comments into you_forgot, this_is_wrong, best_story, and question clusters", () => {
    const mined = mineV2Comments(
      [
        { authorHandle: "alice", text: "You forgot Poland!" },
        { authorHandle: "charlie", text: "This is wrong because rent in Zurich is 2x higher." },
        { authorHandle: "dave", text: "My wife laughed at #4, happened to me last year." },
        { authorHandle: "eve", text: "How long did this take?" },
      ],
      "Coffee prices chart",
    );
    expect(mined).toMatchObject({ totalComments: 4, youForgotCount: 1, thisIsWrongCount: 1 });
    expect(mined.clusters.map((c) => c.clusterType)).toStrictEqual([
      "you_forgot",
      "this_is_wrong",
      "best_story",
      "question",
    ]);
  });
});
