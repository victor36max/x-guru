import { eq } from "drizzle-orm";
import type { XguruDatabaseHandle } from "../db/client.js";
import { type PostRow, posts } from "../db/schema.js";
import { classifyStrangerPost } from "../rules/writing/stranger.js";
import type { ImportedXPostRecord, XArchiveImportResult } from "./types.js";

export { parseCsvRows, parseXAnalyticsCsv, parseXArchiveJson } from "./importer-parse.js";

export interface ImportXPostsOptions {
  readonly includeReplies?: boolean;
}

function buildMetricsPatch(record: ImportedXPostRecord) {
  return {
    views: record.views,
    likes: record.likes,
    replies: record.replies,
    reposts: record.reposts,
    quotes: record.quotes,
    bookmarks: record.bookmarks,
    profileVisits: record.profileVisits,
    followsAttributed: record.followsAttributed,
    copyLinks: record.copyLinks,
  };
}

function upsertImportedRecord(
  handle: XguruDatabaseHandle,
  record: ImportedXPostRecord,
): { readonly post: PostRow; readonly updated: boolean } {
  const existing = handle.db.select().from(posts).where(eq(posts.xPostId, record.xPostId)).get();
  if (existing !== undefined) {
    return {
      post: handle.repos.posts.updatePostMetrics(existing.id, buildMetricsPatch(record)),
      updated: true,
    };
  }

  const sfAudit = classifyStrangerPost(record.body);
  const created = handle.repos.posts.createScratchPost({
    kind: "original",
    rawDraft: record.body,
    body: record.body,
    createdAt: record.publishedAt,
  });
  handle.repos.posts.updatePost(created.id, { sfGrade: sfAudit.grade });
  handle.repos.posts.publishPost(created.id, {
    publishedAt: record.publishedAt,
    xPostId: record.xPostId,
  });
  return {
    post: handle.repos.posts.updatePostMetrics(created.id, buildMetricsPatch(record)),
    updated: false,
  };
}

/**
 * Imports parsed X posts into local SQLite (deduplicating by `x_post_id` and preserving batch math).
 */
export function importXPostsIntoDb(
  handle: XguruDatabaseHandle,
  records: readonly ImportedXPostRecord[],
  options: ImportXPostsOptions = {},
): XArchiveImportResult {
  const includeReplies = options.includeReplies === true;
  let importedCount = 0;
  let updatedCount = 0;
  let skippedRepliesCount = 0;
  const savedPosts: PostRow[] = [];

  for (const record of records) {
    if (record.isReply && !includeReplies) {
      skippedRepliesCount += 1;
      continue;
    }
    const { post, updated } = upsertImportedRecord(handle, record);
    if (updated) {
      updatedCount += 1;
    } else {
      importedCount += 1;
    }
    savedPosts.push(post);
  }

  return {
    parsedCount: records.length,
    importedCount,
    updatedCount,
    skippedRepliesCount,
    posts: savedPosts,
  };
}
