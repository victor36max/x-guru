import { eq } from "drizzle-orm";
import {
  RESURRECTION_COOLDOWN_DAYS,
  RESURRECTION_MAX_TRIES,
  computeNextRetrySchedule,
} from "../../rules/analytics/resurrection.js";
import { type XguruDb, type XguruTransaction, writeTransaction } from "../migrate.js";
import { type PostRow, posts } from "../schema.js";
import { DbConstraintError, requireEntity, requireRow } from "./errors.js";
import type { RecordResurrectionRetryOptions } from "./posts-types.js";
import { addHoursIso, newId, nowIso } from "./utils.js";

const SCRATCH_TTL_HOURS = 24;

function buildRetryBody(
  originalBody: string,
  mode: "verbatim" | "new_hook",
  customFirstLine?: string,
): string {
  const custom = customFirstLine?.trim() ?? "";
  if (custom.length > 0) {
    const rest = originalBody.split("\n").slice(1).join("\n");
    return rest.length > 0 ? `${custom}\n${rest}` : custom;
  }
  return mode === "verbatim" ? originalBody : `[REWRITE LINE 1 HOOK]\n${originalBody}`;
}

function assertRetryAllowed(existing: PostRow, nowMs: number): void {
  if (existing.retryCount >= RESURRECTION_MAX_TRIES) {
    throw new DbConstraintError(
      "MAX_RESURRECTION_TRIES",
      `Post ${existing.id} has already completed all ${String(RESURRECTION_MAX_TRIES)}/3 resurrection attempts.`,
    );
  }
  if (existing.retryCount > 0 && existing.nextRetryAt !== null) {
    const nextMs = Date.parse(existing.nextRetryAt);
    if (!Number.isNaN(nextMs) && nowMs < nextMs) {
      throw new DbConstraintError(
        "RESURRECTION_COOLDOWN_ACTIVE",
        `7-day retry cooldown active until ${existing.nextRetryAt.slice(0, 10)} (${String(RESURRECTION_COOLDOWN_DAYS)} days between tries).`,
      );
    }
  }
}

function insertRetryScratchpad(
  tx: XguruTransaction,
  existing: PostRow,
  retryBody: string,
  timestamp: string,
): PostRow {
  return requireRow(
    tx
      .insert(posts)
      .values({
        id: newId(),
        status: "scratch_24h",
        kind: existing.kind === "intro" ? "intro" : "original",
        shape: existing.shape,
        topicPillarId: existing.topicPillarId,
        storyId: existing.storyId,
        parentPostId: existing.id,
        rawDraft: existing.body,
        body: retryBody,
        scratchExpiresAt: addHoursIso(timestamp, SCRATCH_TTL_HOURS),
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "POST_RETRY_CREATE_FAILED",
    "Failed to create resurrection retry scratchpad.",
  );
}

export function recordResurrectionRetryRow(
  db: XguruDb,
  postId: string,
  options: RecordResurrectionRetryOptions = {},
) {
  const timestamp = options.nowIso ?? nowIso();
  const parsedNow = Date.parse(timestamp);
  const nowMs = Number.isNaN(parsedNow) ? Date.now() : parsedNow;

  return writeTransaction(db, (tx) => {
    const existing = requireEntity(
      tx.select().from(posts).where(eq(posts.id, postId)).get(),
      "post",
      postId,
    );
    assertRetryAllowed(existing, nowMs);
    const schedule = computeNextRetrySchedule(nowMs, existing.retryCount);
    const attemptNumber: 1 | 2 | 3 =
      schedule.nextRetryCount <= 1 ? 1 : schedule.nextRetryCount === 2 ? 2 : 3;
    const sourcePost = requireEntity(
      tx
        .update(posts)
        .set({
          retryCount: schedule.nextRetryCount,
          nextRetryAt: schedule.nextRetryAtIso,
          isResurrectionCandidate: schedule.exhausted ? false : existing.isResurrectionCandidate,
          updatedAt: timestamp,
        })
        .where(eq(posts.id, postId))
        .returning()
        .get(),
      "post",
      postId,
    );
    const retryBody = buildRetryBody(
      existing.body,
      options.mode ?? "new_hook",
      options.customFirstLine,
    );
    const retryPost = insertRetryScratchpad(tx, existing, retryBody, timestamp);
    return {
      sourcePost,
      retryPost,
      attemptNumber,
      maxAttempts: RESURRECTION_MAX_TRIES,
      nextRetryAt: schedule.nextRetryAtIso,
    };
  });
}
