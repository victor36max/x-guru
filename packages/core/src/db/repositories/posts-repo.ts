import { desc, eq, sql } from "drizzle-orm";
import type { XguruDb, XguruTransaction } from "../migrate.js";
import { type PostRow, posts, storyBank } from "../schema.js";
import type { FiveChecksState, HookArchetype, PostKind, PostShape, SfGrade } from "../types.js";
import { DbConstraintError, addHoursIso, newId, nowIso, requireRow } from "./errors.js";
import { requireEntity } from "./not-found-error.js";
import { createPostsArtifactsRepository } from "./posts-artifacts-repo.js";
import { createPostsQueryRepository } from "./posts-queries-repo.js";

const SCRATCH_TTL_HOURS = 24;
const AUDITION_WINDOW_HOURS = 2;
const FOR_YOU_TTL_HOURS = 48;
const BATCH_SIZE = 30;

export interface CreateScratchPostInput {
  kind?: PostKind;
  shape?: PostShape | null;
  topicPillarId?: string | null;
  storyId?: string | null;
  hookArchetype?: HookArchetype | null;
  starterId?: string | null;
  parentPostId?: string | null;
  seriesName?: string | null;
  seriesPart?: number | null;
  rawDraft?: string;
  body?: string;
  seededFirstComment?: string | null;
  splitLinkReply?: string | null;
  deliberateOmission?: string | null;
  sendabilityWho?: string | null;
  sendabilityWhy?: string | null;
  quotedXPostId?: string | null;
  createdAt?: string;
}

export interface UpdatePostInput {
  kind?: PostKind;
  shape?: PostShape | null;
  topicPillarId?: string | null;
  storyId?: string | null;
  hookArchetype?: HookArchetype | null;
  starterId?: string | null;
  seriesName?: string | null;
  seriesPart?: number | null;
  v2BridgeReplyId?: string | null;
  rawDraft?: string;
  body?: string;
  seededFirstComment?: string | null;
  splitLinkReply?: string | null;
  deliberateOmission?: string | null;
  sendabilityWho?: string | null;
  sendabilityWhy?: string | null;
  sfGrade?: SfGrade | null;
  numericQaVerified?: boolean;
  quotedXPostId?: string | null;
  isResurrectionCandidate?: boolean;
  status?: "scratch_24h" | "archived";
}

export interface PublishPostOptions {
  publishedAt?: string;
  xPostId?: string | null;
  v2BridgeReplyId?: string | null;
}

export interface UpdatePostMetricsInput {
  views?: number;
  followerImpressions?: number;
  nonFollowerImpressions?: number;
  qualifiedImpressions?: number;
  profileVisits?: number;
  copyLinks?: number;
  likes?: number;
  replies?: number;
  reposts?: number;
  quotes?: number;
  bookmarks?: number;
  followsAttributed?: number;
  isResurrectionCandidate?: boolean;
}

function createScratchPostRow(db: XguruDb, input: CreateScratchPostInput = {}): PostRow {
  const timestamp = input.createdAt ?? nowIso();
  return requireRow(
    db
      .insert(posts)
      .values({
        id: newId(),
        status: "scratch_24h",
        kind: input.kind ?? "original",
        shape: input.shape ?? null,
        topicPillarId: input.topicPillarId ?? null,
        storyId: input.storyId ?? null,
        hookArchetype: input.hookArchetype ?? null,
        starterId: input.starterId ?? null,
        parentPostId: input.parentPostId ?? null,
        seriesName: input.seriesName ?? null,
        seriesPart: input.seriesPart ?? null,
        rawDraft: input.rawDraft ?? "",
        body: input.body ?? "",
        seededFirstComment: input.seededFirstComment ?? null,
        splitLinkReply: input.splitLinkReply ?? null,
        deliberateOmission: input.deliberateOmission ?? null,
        sendabilityWho: input.sendabilityWho ?? null,
        sendabilityWhy: input.sendabilityWhy ?? null,
        quotedXPostId: input.quotedXPostId ?? null,
        scratchExpiresAt: addHoursIso(timestamp, SCRATCH_TTL_HOURS),
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "POST_CREATE_FAILED",
    "Failed to create scratch post.",
  );
}

function updatePostRow(db: XguruDb, id: string, patch: UpdatePostInput): PostRow {
  return requireEntity(
    db
      .update(posts)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(posts.id, id))
      .returning()
      .get(),
    "post",
    id,
  );
}

function recordFiveChecksGateRow(
  db: XguruDb,
  postId: string,
  checks: FiveChecksState,
  readAloudConfirmed: boolean,
): PostRow {
  return requireEntity(
    db
      .update(posts)
      .set({
        fiveChecksJson: checks,
        gatePassed: checks.passed,
        readAloudConfirmed,
        updatedAt: nowIso(),
      })
      .where(eq(posts.id, postId))
      .returning()
      .get(),
    "post",
    postId,
  );
}

function queuePostForSpacingRow(db: XguruDb, postId: string, scheduledFor: string): PostRow {
  return db.transaction((tx) => {
    const existing = requireEntity(
      tx.select().from(posts).where(eq(posts.id, postId)).get(),
      "post",
      postId,
    );
    if (!existing.gatePassed) {
      throw new DbConstraintError(
        "GATE_NOT_PASSED",
        "Posts must pass the 5-Check Publish Gate before entering the opt-in spacing queue.",
      );
    }
    return requireEntity(
      tx
        .update(posts)
        .set({ status: "spaced_queue", scheduledFor, updatedAt: nowIso() })
        .where(eq(posts.id, postId))
        .returning()
        .get(),
      "post",
      postId,
    );
  });
}

function resolveBatchSequence(
  tx: XguruTransaction,
  existing: PostRow,
): { sequenceNumber: number; batchNumber: number } {
  if (existing.sequenceNumber !== null && existing.batchNumber !== null) {
    return { sequenceNumber: existing.sequenceNumber, batchNumber: existing.batchNumber };
  }
  const latest = tx
    .select({ sequenceNumber: posts.sequenceNumber })
    .from(posts)
    .where(sql`${posts.sequenceNumber} IS NOT NULL`)
    .orderBy(desc(posts.sequenceNumber))
    .limit(1)
    .get();
  const sequenceNumber = (latest?.sequenceNumber ?? 0) + 1;
  return { sequenceNumber, batchNumber: Math.floor((sequenceNumber - 1) / BATCH_SIZE) + 1 };
}

function publishPostRow(db: XguruDb, postId: string, options: PublishPostOptions = {}): PostRow {
  return db.transaction((tx) => {
    const existing = requireEntity(
      tx.select().from(posts).where(eq(posts.id, postId)).get(),
      "post",
      postId,
    );

    const publishedAt = options.publishedAt ?? existing.publishedAt ?? nowIso();
    const { sequenceNumber, batchNumber } = resolveBatchSequence(tx, existing);
    const updated = requireEntity(
      tx
        .update(posts)
        .set({
          status: "published",
          publishedAt,
          auditionEndsAt: addHoursIso(publishedAt, AUDITION_WINDOW_HOURS),
          ttlExpiresAt: addHoursIso(publishedAt, FOR_YOU_TTL_HOURS),
          sequenceNumber,
          batchNumber,
          xPostId: options.xPostId ?? existing.xPostId,
          v2BridgeReplyId: options.v2BridgeReplyId ?? existing.v2BridgeReplyId,
          updatedAt: nowIso(),
        })
        .where(eq(posts.id, postId))
        .returning()
        .get(),
      "post",
      postId,
    );

    if (existing.status !== "published" && existing.storyId !== null) {
      tx.update(storyBank)
        .set({ usedCount: sql`${storyBank.usedCount} + 1`, updatedAt: nowIso() })
        .where(eq(storyBank.id, existing.storyId))
        .run();
    }
    return updated;
  });
}

function updatePostMetricsRow(
  db: XguruDb,
  postId: string,
  metrics: UpdatePostMetricsInput,
): PostRow {
  return requireEntity(
    db
      .update(posts)
      .set({ ...metrics, updatedAt: nowIso() })
      .where(eq(posts.id, postId))
      .returning()
      .get(),
    "post",
    postId,
  );
}

export function createPostsRepository(db: XguruDb) {
  return {
    ...createPostsQueryRepository(db),
    ...createPostsArtifactsRepository(db),
    createScratchPost: (input?: CreateScratchPostInput) => createScratchPostRow(db, input),
    updatePost: (id: string, patch: UpdatePostInput) => updatePostRow(db, id, patch),
    deletePost: (id: string) => db.delete(posts).where(eq(posts.id, id)).run().changes > 0,
    recordFiveChecksGate: (postId: string, checks: FiveChecksState, readAloudConfirmed: boolean) =>
      recordFiveChecksGateRow(db, postId, checks, readAloudConfirmed),
    queuePostForSpacing: (postId: string, scheduledFor: string) =>
      queuePostForSpacingRow(db, postId, scheduledFor),
    publishPost: (postId: string, options?: PublishPostOptions) =>
      publishPostRow(db, postId, options),
    updatePostMetrics: (postId: string, metrics: UpdatePostMetricsInput) =>
      updatePostMetricsRow(db, postId, metrics),
  };
}
