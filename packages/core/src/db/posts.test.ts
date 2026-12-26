import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DbConstraintError,
  EntityNotFoundError,
  type FiveChecksState,
  type XguruDatabaseHandle,
  openDatabase,
} from "./index.js";

const handles: XguruDatabaseHandle[] = [];
const tempDirs: string[] = [];

const PASSING_GATE: FiveChecksState = {
  strangerLegible: true,
  stopForLineOne: true,
  clearSendability: true,
  onlyIKnowDetail: true,
  stayAndAnswerTwoHours: true,
  score: 5,
  passed: true,
  evaluatedAt: "2026-12-20T11:00:00.000Z",
};

function createTestDb(): XguruDatabaseHandle {
  const dir = mkdtempSync(join(tmpdir(), "xguru-posts-"));
  tempDirs.push(dir);
  const handle = openDatabase({ env: { XGURU_DATA_DIR: dir } });
  handles.push(handle);
  return handle;
}

afterEach(() => {
  for (const handle of handles.splice(0)) {
    handle.close();
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("posts 5-check gate and publish lifecycle", () => {
  it("enforces 24h scratch TTL, spacing gate, audition/TTL timestamps, and story counter", () => {
    const { repos } = createTestDb();
    const [pillar] = repos.profile.setTopicPillars([
      { slot: 1, label: "Tools", category: "money" },
    ]);
    const story = repos.vault.createStory({
      title: "SQLite WAL",
      rawNote: "Single file survives",
      sharpDetail: "Zero infra bill",
      onlyIKnowFact: "Tested across 5 worktrees",
    });

    const scratch = repos.posts.createScratchPost({
      topicPillarId: pillar?.id,
      storyId: story.id,
      body: "Original post body",
      createdAt: "2026-12-20T10:00:00.000Z",
    });

    expect(repos.posts.listExpiredScratchPosts("2026-12-21T10:00:01.000Z")).toHaveLength(1);
    expect(() => repos.posts.queuePostForSpacing(scratch.id, "2026-12-22T12:00:00.000Z")).toThrow(
      DbConstraintError,
    );

    repos.posts.recordFiveChecksGate(scratch.id, PASSING_GATE, true);
    expect(repos.posts.queuePostForSpacing(scratch.id, "2026-12-20T12:00:00.000Z").status).toBe(
      "spaced_queue",
    );

    const published = repos.posts.publishPost(scratch.id, {
      publishedAt: "2026-12-20T12:00:00.000Z",
      xPostId: "x-1001",
    });
    expect(published.sequenceNumber).toBe(1);
    expect(published.auditionEndsAt).toBe("2026-12-20T14:00:00.000Z");
    expect(published.ttlExpiresAt).toBe("2026-12-22T12:00:00.000Z");
    expect(repos.vault.getStory(story.id)?.usedCount).toBe(1);
    expect(repos.posts.publishPost(scratch.id).sequenceNumber).toBe(1);
    expect(repos.posts.listPosts({ topicPillarId: pillar?.id })).toHaveLength(1);
    expect(repos.posts.listPosts()).toHaveLength(1);
    expect(repos.posts.listActiveAuditionPosts("2026-12-20T13:00:00.000Z")).toHaveLength(1);
    expect(repos.posts.listSelfQuoteDuePosts("2026-12-25T12:00:00.000Z")).toHaveLength(1);
  });
});

describe("Batch-of-30 rollover, metrics, and missing post errors", () => {
  it("rolls Batch-of-30 at post #31, updates metrics, and raises EntityNotFoundError", () => {
    const { repos } = createTestDb();
    let lastId = "";

    for (let index = 1; index <= 31; index += 1) {
      const draft = repos.posts.createScratchPost({ body: `Post ${String(index)}` });
      const pub = repos.posts.publishPost(draft.id, {
        publishedAt: `2026-12-20T12:${String(index).padStart(2, "0")}:00.000Z`,
      });
      lastId = pub.id;
    }

    expect(repos.posts.listBatchPosts(1)).toHaveLength(30);
    expect(repos.posts.listBatchPosts(2)).toHaveLength(1);

    const updated = repos.posts.updatePostMetrics(lastId, {
      views: 1450,
      followerImpressions: 200,
      nonFollowerImpressions: 1250,
      qualifiedImpressions: 800,
      profileVisits: 45,
      copyLinks: 12,
      bookmarks: 34,
      isResurrectionCandidate: true,
    });
    expect(updated.qualifiedImpressions).toBe(800);
    expect(repos.posts.listResurrectionCandidates()).toHaveLength(1);
    expect(repos.posts.listPosts({ batchNumber: 2, status: "published" })).toHaveLength(1);
    expect(repos.posts.updatePost(lastId, { sfGrade: "S", numericQaVerified: true }).sfGrade).toBe(
      "S",
    );
    expect(repos.posts.deletePost(lastId)).toBe(true);
    expect(repos.posts.getPost(lastId)).toBeUndefined();

    expect(() => repos.posts.updatePost("missing", { sfGrade: "S" })).toThrow(EntityNotFoundError);
    expect(() => repos.posts.publishPost("missing")).toThrow(EntityNotFoundError);
    expect(() => repos.posts.queuePostForSpacing("missing", "2026-12-22T12:00:00.000Z")).toThrow(
      EntityNotFoundError,
    );
    expect(() => repos.posts.updatePostMetrics("missing", { views: 10 })).toThrow(
      EntityNotFoundError,
    );
  });
});

describe("hook_candidates repository", () => {
  it("validates 5-line hook slots and enforces single selected hook", () => {
    const { repos } = createTestDb();
    const v1 = repos.posts.publishPost(repos.posts.createScratchPost({ body: "V1 hit" }).id);

    expect(() =>
      repos.posts.upsertHookCandidates(v1.id, [
        { slot: 1, text: "A", selected: true },
        { slot: 2, text: "B", selected: true },
      ]),
    ).toThrow(DbConstraintError);
    expect(() =>
      repos.posts.upsertHookCandidates(v1.id, [
        { slot: 1, text: "A" },
        { slot: 1, text: "B" },
      ]),
    ).toThrow(DbConstraintError);
    expect(() => repos.posts.upsertHookCandidates("missing", [{ slot: 1, text: "A" }])).toThrow(
      EntityNotFoundError,
    );

    const hooks = repos.posts.upsertHookCandidates(v1.id, [
      { slot: 1, text: "Cliché 1", archetype: "confession" },
      { slot: 4, text: "Real voice line", archetype: "uncomfortable_number", selected: true },
      { slot: 5, text: "Even sharper line", archetype: "little_scene" },
    ]);
    expect(hooks).toHaveLength(3);
    expect(repos.posts.selectHookCandidate(v1.id, 5).slot).toBe(5);
    expect(repos.posts.listHookCandidates(v1.id).filter((row) => row.selected)).toHaveLength(1);
    expect(() => repos.posts.selectHookCandidate(v1.id, 3)).toThrow(EntityNotFoundError);
  });
});

describe("visual_assets and v2_comment_mines repositories", () => {
  it("stores 2000x2000 visual assets and links V2 comment mines", () => {
    const { repos } = createTestDb();
    const v1 = repos.posts.publishPost(repos.posts.createScratchPost({ body: "V1 hit" }).id);
    const v2 = repos.posts.createScratchPost({ kind: "v2", parentPostId: v1.id, body: "V2 hit" });

    const asset = repos.posts.createVisualAsset({
      postId: v1.id,
      templateType: "quadrant",
      title: "How cooked is your stack?",
      specJson: { items: [{ label: "SQLite", x: 0.9, y: 0.9 }], theme: "midnight_enamel" },
      watermarkHandle: "@builder_demo",
      disclaimerText: "Based on vibes. Not advice.",
    });
    expect(asset.widthPx).toBe(2000);
    expect(
      repos.posts.updateVisualAsset(asset.id, { numericQaVerified: true }).numericQaVerified,
    ).toBe(true);
    expect(repos.posts.listVisualAssets(v1.id)).toHaveLength(1);
    expect(repos.posts.listVisualAssets()).toHaveLength(1);

    repos.posts.createCommentMine({
      sourcePostId: v1.id,
      clusterType: "you_forgot",
      clusterLabel: "SQLite WAL backup story",
      commentCount: 14,
      sampleComments: ["You forgot Litestream!"],
    });
    expect(repos.posts.listCommentMines(v1.id)).toHaveLength(1);
    expect(repos.posts.linkCommentMinesToV2(v1.id, v2.id)[0]?.v2PostId).toBe(v2.id);
    expect(() => repos.posts.updateVisualAsset("missing", { title: "x" })).toThrow(
      EntityNotFoundError,
    );
  });
});
