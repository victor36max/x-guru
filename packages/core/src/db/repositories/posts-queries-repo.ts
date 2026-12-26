import { and, asc, desc, eq, gte, isNotNull, lt, lte } from "drizzle-orm";
import type { XguruDb } from "../migrate.js";
import { type PostRow, posts } from "../schema.js";
import type { PostStatus } from "../types.js";
import { addHoursIso, nowIso } from "./utils.js";

const SELF_QUOTE_MIN_HOURS = 96;
const SELF_QUOTE_MAX_HOURS = 168;

function listPostRows(
  db: XguruDb,
  filter: { status?: PostStatus; batchNumber?: number; topicPillarId?: string } = {},
): PostRow[] {
  const conditions = [];
  if (filter.status !== undefined) {
    conditions.push(eq(posts.status, filter.status));
  }
  if (filter.batchNumber !== undefined) {
    conditions.push(eq(posts.batchNumber, filter.batchNumber));
  }
  if (filter.topicPillarId !== undefined) {
    conditions.push(eq(posts.topicPillarId, filter.topicPillarId));
  }
  if (conditions.length === 0) {
    return db.select().from(posts).orderBy(desc(posts.createdAt)).all();
  }
  return db
    .select()
    .from(posts)
    .where(and(...conditions))
    .orderBy(desc(posts.createdAt))
    .all();
}

function listSelfQuoteDuePostRows(db: XguruDb, asOfIso: string = nowIso()): PostRow[] {
  const windowStart = addHoursIso(asOfIso, -SELF_QUOTE_MAX_HOURS);
  const windowEnd = addHoursIso(asOfIso, -SELF_QUOTE_MIN_HOURS);
  return db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.status, "published"),
        gte(posts.publishedAt, windowStart),
        lt(posts.publishedAt, windowEnd),
      ),
    )
    .orderBy(desc(posts.views))
    .all();
}

export function createPostsQueryRepository(db: XguruDb) {
  return {
    getPost: (id: string) => db.select().from(posts).where(eq(posts.id, id)).get(),
    listPosts: (filter?: { status?: PostStatus; batchNumber?: number; topicPillarId?: string }) =>
      listPostRows(db, filter),
    listExpiredScratchPosts: (asOfIso: string = nowIso()) =>
      db
        .select()
        .from(posts)
        .where(and(eq(posts.status, "scratch_24h"), lte(posts.scratchExpiresAt, asOfIso)))
        .orderBy(asc(posts.scratchExpiresAt))
        .all(),
    listBatchPosts: (batchNumber: number) =>
      db
        .select()
        .from(posts)
        .where(and(eq(posts.status, "published"), eq(posts.batchNumber, batchNumber)))
        .orderBy(asc(posts.sequenceNumber))
        .all(),
    listActiveAuditionPosts: (asOfIso: string = nowIso()) =>
      db
        .select()
        .from(posts)
        .where(
          and(
            eq(posts.status, "published"),
            isNotNull(posts.auditionEndsAt),
            lte(posts.publishedAt, asOfIso),
            gte(posts.auditionEndsAt, asOfIso),
          ),
        )
        .orderBy(asc(posts.auditionEndsAt))
        .all(),
    listResurrectionCandidates: () =>
      db
        .select()
        .from(posts)
        .where(eq(posts.isResurrectionCandidate, true))
        .orderBy(desc(posts.publishedAt))
        .all(),
    listSelfQuoteDuePosts: (asOfIso?: string) => listSelfQuoteDuePostRows(db, asOfIso),
  };
}
