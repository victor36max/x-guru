import { desc, eq, sql } from "drizzle-orm";
import { type XguruDb, type XguruTransaction, writeTransaction } from "../migrate.js";
import { type PostRow, posts, storyBank } from "../schema.js";
import type { FiveChecksState, PostKind } from "../types.js";
import { DbConstraintError, requireEntity, requireRow } from "./errors.js";
import { createPostsArtifactsRepository } from "./posts-artifacts-repo.js";
import { createPostsQueryRepository } from "./posts-queries-repo.js";
import { recordResurrectionRetryRow } from "./posts-resurrection-repo.js";
import type {
  CreateScratchPostInput,
  FiveChecksInput,
  PublishPostOptions,
  RecordResurrectionRetryOptions,
  UpdatePostInput,
  UpdatePostMetricsInput,
} from "./posts-types.js";
import { addHoursIso, newId, nowIso } from "./utils.js";

export type {
  CreateScratchPostInput,
  FiveChecksInput,
  PublishPostOptions,
  RecordResurrectionRetryOptions,
  UpdatePostInput,
  UpdatePostMetricsInput,
};

const SCRATCH_TTL_HOURS = 24;
const AUDITION_WINDOW_HOURS = 2;
const FOR_YOU_TTL_HOURS = 48;
const BATCH_SIZE = 30;
const FIVE_CHECKS_PASS_SCORE = 4;

const AUDITION_ELIGIBLE_KINDS: Record<PostKind, boolean> = {
  original: true,
  v2: true,
  intro: true,
  lets_connect: true,
  quote: false,
  self_quote: false,
};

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
        numericQaVerified: input.numericQaVerified ?? false,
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
  return writeTransaction(db, (tx) => {
    const existing = requireEntity(
      tx.select().from(posts).where(eq(posts.id, id)).get(),
      "post",
      id,
    );
    const copyChanged =
      (patch.body !== undefined && patch.body !== existing.body) ||
      (patch.splitLinkReply !== undefined && patch.splitLinkReply !== existing.splitLinkReply) ||
      (patch.seededFirstComment !== undefined &&
        patch.seededFirstComment !== existing.seededFirstComment);
    const gateReset = copyChanged
      ? {
          gatePassed: false,
          readAloudConfirmed: false,
          fiveChecksJson: null,
          ...(existing.status === "spaced_queue" && patch.status === undefined
            ? { status: "scratch_24h" as const, scheduledFor: null }
            : {}),
        }
      : {};
    return requireEntity(
      tx
        .update(posts)
        .set({ ...patch, ...gateReset, updatedAt: nowIso() })
        .where(eq(posts.id, id))
        .returning()
        .get(),
      "post",
      id,
    );
  });
}

function recordFiveChecksGateRow(
  db: XguruDb,
  postId: string,
  checks: FiveChecksInput,
  readAloudConfirmed: boolean,
): PostRow {
  const score = [
    checks.strangerLegible,
    checks.stopForLineOne,
    checks.clearSendability,
    checks.onlyIKnowDetail,
    checks.stayAndAnswerTwoHours,
  ].filter(Boolean).length;
  const passed = readAloudConfirmed && score >= FIVE_CHECKS_PASS_SCORE;
  const timestamp = nowIso();
  const canonicalChecks: FiveChecksState = {
    strangerLegible: checks.strangerLegible,
    stopForLineOne: checks.stopForLineOne,
    clearSendability: checks.clearSendability,
    onlyIKnowDetail: checks.onlyIKnowDetail,
    stayAndAnswerTwoHours: checks.stayAndAnswerTwoHours,
    score,
    passed,
    evaluatedAt: checks.evaluatedAt ?? timestamp,
  };

  return requireEntity(
    db
      .update(posts)
      .set({
        fiveChecksJson: canonicalChecks,
        gatePassed: passed,
        readAloudConfirmed,
        updatedAt: timestamp,
      })
      .where(eq(posts.id, postId))
      .returning()
      .get(),
    "post",
    postId,
  );
}

function queuePostForSpacingRow(db: XguruDb, postId: string, scheduledFor: string): PostRow {
  return writeTransaction(db, (tx) => {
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
  return writeTransaction(db, (tx) => {
    const existing = requireEntity(
      tx.select().from(posts).where(eq(posts.id, postId)).get(),
      "post",
      postId,
    );

    const publishedAt = options.publishedAt ?? existing.publishedAt ?? nowIso();
    const { sequenceNumber, batchNumber } = resolveBatchSequence(tx, existing);
    const auditionEndsAt = AUDITION_ELIGIBLE_KINDS[existing.kind]
      ? addHoursIso(publishedAt, AUDITION_WINDOW_HOURS)
      : null;
    const updated = requireEntity(
      tx
        .update(posts)
        .set({
          status: "published",
          publishedAt,
          auditionEndsAt,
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
    recordFiveChecksGate: (postId: string, checks: FiveChecksInput, readAloudConfirmed: boolean) =>
      recordFiveChecksGateRow(db, postId, checks, readAloudConfirmed),
    queuePostForSpacing: (postId: string, scheduledFor: string) =>
      queuePostForSpacingRow(db, postId, scheduledFor),
    publishPost: (postId: string, options?: PublishPostOptions) =>
      publishPostRow(db, postId, options),
    updatePostMetrics: (postId: string, metrics: UpdatePostMetricsInput) =>
      updatePostMetricsRow(db, postId, metrics),
    recordResurrectionRetry: (postId: string, options?: RecordResurrectionRetryOptions) =>
      recordResurrectionRetryRow(db, postId, options),
  };
}
