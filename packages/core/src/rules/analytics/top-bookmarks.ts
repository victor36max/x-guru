import { DAY_MS } from "./resurrection.js";

export const TOP_BOOKMARKS_WINDOW_DAYS = 7;
export const TOP_BOOKMARKS_DEFAULT_LIMIT = 3;

export interface TopBookmarkPostInput {
  readonly id: string;
  readonly body: string;
  readonly bookmarks: number;
  readonly views: number;
  readonly likes?: number;
  readonly publishedAt: string | null;
  readonly createdAt?: string;
  readonly shape?: string | null;
}

export interface TopBookmarkedPostItem {
  readonly id: string;
  readonly preview: string;
  readonly bookmarks: number;
  readonly views: number;
  readonly likes: number;
  readonly bookmarkToLikeRatio: number | null;
  readonly publishedAt: string | null;
  readonly shape: string | null;
}

export type TopBookmarksWindowMode = "last_7_days" | "all_time_fallback" | "empty";

export interface WeeklyTopBookmarksResult {
  readonly window: TopBookmarksWindowMode;
  readonly windowDays: number;
  readonly items: readonly TopBookmarkedPostItem[];
  readonly totalBookmarkedLast7Days: number;
  readonly totalBookmarkedAllTime: number;
}

function parsePostTimestampMs(post: TopBookmarkPostInput): number | null {
  const raw = post.publishedAt ?? post.createdAt;
  if (raw === null || raw === undefined || raw.trim().length === 0) {
    return null;
  }
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

function toBookmarkedItem(post: TopBookmarkPostInput): TopBookmarkedPostItem {
  const likes = Math.max(0, post.likes ?? 0);
  const firstLine = (post.body.split("\n")[0] ?? post.body).trim();
  const preview = firstLine.length > 120 ? `${firstLine.slice(0, 117)}...` : firstLine;
  return {
    id: post.id,
    preview,
    bookmarks: post.bookmarks,
    views: post.views,
    likes,
    bookmarkToLikeRatio: likes > 0 ? Number((post.bookmarks / likes).toFixed(2)) : null,
    publishedAt: post.publishedAt,
    shape: post.shape ?? null,
  };
}

function compareByBookmarksDesc(left: TopBookmarkPostInput, right: TopBookmarkPostInput): number {
  if (right.bookmarks !== left.bookmarks) {
    return right.bookmarks - left.bookmarks;
  }
  if (right.views !== left.views) {
    return right.views - left.views;
  }
  return (parsePostTimestampMs(right) ?? 0) - (parsePostTimestampMs(left) ?? 0);
}

function pickTopBookmarked(
  posts: readonly TopBookmarkPostInput[],
  limit: number,
): readonly TopBookmarkedPostItem[] {
  return posts
    .toSorted(compareByBookmarksDesc)
    .slice(0, limit)
    .map((post) => toBookmarkedItem(post));
}

export function selectWeeklyTopBookmarkedPosts(
  posts: readonly TopBookmarkPostInput[],
  nowMs: number,
  options: { readonly windowDays?: number; readonly limit?: number } = {},
): WeeklyTopBookmarksResult {
  const windowDays = Math.max(1, Math.floor(options.windowDays ?? TOP_BOOKMARKS_WINDOW_DAYS));
  const limit = Math.max(1, Math.floor(options.limit ?? TOP_BOOKMARKS_DEFAULT_LIMIT));
  const cutoffMs = nowMs - windowDays * DAY_MS;

  const bookmarkedAllTime = posts.filter((post) => post.bookmarks > 0);
  const bookmarkedLast7Days = bookmarkedAllTime.filter((post) => {
    const ts = parsePostTimestampMs(post);
    return ts !== null && ts >= cutoffMs && ts <= nowMs;
  });

  if (bookmarkedLast7Days.length > 0) {
    return {
      window: "last_7_days",
      windowDays,
      items: pickTopBookmarked(bookmarkedLast7Days, limit),
      totalBookmarkedLast7Days: bookmarkedLast7Days.length,
      totalBookmarkedAllTime: bookmarkedAllTime.length,
    };
  }
  if (bookmarkedAllTime.length > 0) {
    return {
      window: "all_time_fallback",
      windowDays,
      items: pickTopBookmarked(bookmarkedAllTime, limit),
      totalBookmarkedLast7Days: 0,
      totalBookmarkedAllTime: bookmarkedAllTime.length,
    };
  }
  return {
    window: "empty",
    windowDays,
    items: [],
    totalBookmarkedLast7Days: 0,
    totalBookmarkedAllTime: 0,
  };
}
