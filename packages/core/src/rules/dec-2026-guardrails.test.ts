import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  CIRCLE_OF_50_TARGET,
  CROWDED_QUOTE_THRESHOLD,
  DAY_MS,
  X_UNDER_THE_HOOD_URL,
  evaluateMutualCircle,
  evaluateProfileMatch,
  scanBioAndPinnedLinks,
  selectWeeklyTopBookmarkedPosts,
  validateMovingTrainQuote,
} from "../index.js";
import {
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  buildNicheSearchQuery,
  createXApiClient,
  saveLocalCredentials,
} from "../xapi/index.js";

const BASE_MS = Date.UTC(2026, 11, 27, 12, 0, 0);
const harness = createTestDbHarness("xguru-dec2026-");
const extraTempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-dec2026-extra-"));
  extraTempDirs.push(dir);
  return dir;
}

function decodeFirstUrl(urls: readonly string[]): string {
  return decodeURIComponent(urls[0] ?? "");
}

const WINNING_SHAPES_MOCK_DATA = [
  {
    id: "old-winner",
    text: "48h old proven shape with 1800 likes and 600 bookmarks",
    created_at: new Date(BASE_MS - 3 * DAY_MS).toISOString(),
    public_metrics: {
      impression_count: 180_000,
      like_count: 1_800,
      reply_count: 90,
      retweet_count: 120,
      quote_count: 45,
      bookmark_count: 600,
    },
  },
  {
    id: "low-likes",
    text: "Only 120 likes — filtered in winning_shapes",
    created_at: new Date(BASE_MS - 30 * 60_000).toISOString(),
    public_metrics: {
      impression_count: 5_000,
      like_count: 120,
      reply_count: 4,
      retweet_count: 2,
      quote_count: 1,
      bookmark_count: 10,
    },
  },
  {
    id: "zero-likes",
    text: "Zero likes — must also be filtered out by min_faves:1000",
    created_at: new Date(BASE_MS - 20 * 60_000).toISOString(),
    public_metrics: {
      impression_count: 1_000,
      like_count: 0,
      reply_count: 0,
      retweet_count: 0,
      quote_count: 0,
      bookmark_count: 0,
    },
  },
];

function makeWinningShapesMockFetch(seenUrls: string[]): typeof fetch {
  return (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    seenUrls.push(url);
    return Promise.resolve(
      new Response(JSON.stringify({ data: WINNING_SHAPES_MOCK_DATA }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  };
}

afterEach(() => {
  harness.cleanup();
  while (extraTempDirs.length > 0) {
    const dir = extraTempDirs.pop();
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  }
});

describe("ENG-25 — Bio/Pinned Bad-Link Scanner & Profile Match", () => {
  it("flags raw links and shorteners with 1-week account-label risk", () => {
    const clean = scanBioAndPinnedLinks({
      bioText: "Daily SQLite notes so you ship faster.",
      pinnedPostText: "I'm 32\nSolo builder",
    });
    expect(clean.hasAnyRisk).toBe(false);
    expect(clean.underTheHoodUrl).toBe(X_UNDER_THE_HOOD_URL);

    const bioOnly = scanBioAndPinnedLinks({
      bioText: "Tools at https://example.com/app, bit.ly/my-link, and ow.gl/short",
    });
    expect(bioOnly.severity).toBe("bio_link_warning");
    expect(bioOnly.bioShorteners).toEqual(["bit.ly/my-link", "ow.gl/short"]);

    const pinned = scanBioAndPinnedLinks({
      pinnedPostText: "Launch at https://t.co/xyz123 and www.myproduct.io",
    });
    expect(pinned.severity).toBe("pinned_label_risk");
    expect(pinned.warnings[0]).toContain("1-week account label");
  });

  it("embeds linkScan and low mutual density warning in evaluateProfileMatch", () => {
    const res = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "Sharing daily charts. https://bit.ly/abc",
      pinnedPostText: "Try https://example.org/launch",
      followingCount: 150,
      mutualCount: 8,
    });
    expect(res.linkScan.severity).toBe("pinned_label_risk");
    expect(res.mutualDensityWarning).toContain("Low mutual density");

    const unknownMutuals = evaluateProfileMatch({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "Sharing daily SQLite notes.",
      followingCount: 150,
    });
    expect(unknownMutuals.mutualCircle).toBeNull();
    expect(unknownMutuals.mutualDensityWarning).toBeNull();
  });
});

describe("ENG-25 — Source Deduplication Guardrail", () => {
  it("flags crowded quotes (>=50) and viral saturation (>=250K views)", () => {
    const base = {
      sourceAgeMinutes: 30,
      sourceIsClimbing: true,
      topic: "startups",
      quoteText: "No, our startup paid $4,200/mo on cloud before switching to SQLite.",
      canStayForFirst20Replies: true,
    };
    expect(
      validateMovingTrainQuote({ ...base, sourceQuotesCount: 12 }).sourceDeduplicationWarning
        .saturated,
    ).toBe(false);
    const crowded = validateMovingTrainQuote({
      ...base,
      sourceQuotesCount: CROWDED_QUOTE_THRESHOLD,
    });
    expect(crowded.sourceDeduplicationWarning.saturated).toBe(true);
    expect(crowded.sourceDeduplicationWarning.recommendation).toContain("Borrow the format");
    expect(
      validateMovingTrainQuote({ ...base, sourceViews: 300_000 }).sourceDeduplicationWarning
        .saturated,
    ).toBe(true);
  });
});

describe("ENG-25 — min_faves:1000 Niche Search", () => {
  it("builds moving_trains and winning_shapes min_faves:1000 queries", async () => {
    expect(buildNicheSearchQuery("sqlite").xQuery).toBe("sqlite -is:retweet -is:reply");
    const shapes = buildNicheSearchQuery("sqlite", { mode: "winning_shapes" });
    expect(shapes.minFaves).toBe(WINNING_SHAPES_DEFAULT_MIN_FAVES);
    expect(shapes.xQuery).toBe("sqlite min_faves:1000 -is:retweet -is:reply");

    const db = harness.createTestDb();
    const dataDir = makeTempDir();
    saveLocalCredentials({ xapi: { bearerToken: "test-bearer-token" } }, { dataDir });
    const seenUrls: string[] = [];
    const client = createXApiClient({
      handle: db,
      dataDir,
      env: {},
      now: () => new Date(BASE_MS),
      fetchFn: makeWinningShapesMockFetch(seenUrls),
    });
    const res = await client.searchMovingTrains("indie hackers", {
      mode: "winning_shapes",
      minFaves: 1_000,
      triggeredBy: "agent",
    });
    expect(res).toMatchObject({ ok: true, data: [{ id: "old-winner" }] });
    expect(decodeFirstUrl(seenUrls)).toContain("min_faves:1000");
  });
});

describe("ENG-25 — Circle of 50 Mutuals", () => {
  it("tracks Circle of 50 progress and low mutual density warning", () => {
    const low = evaluateMutualCircle({ mutualCount: 12, followingCount: 120 });
    expect(low.target).toBe(CIRCLE_OF_50_TARGET);
    expect(low.progressPct).toBe(24);
    expect(low.mutualReplyWeightMultiplier).toBe(4);
    expect(low.lowMutualDensityWarning).toContain("Low mutual density");
    expect(evaluateMutualCircle({ mutualCount: 54, followingCount: 80 }).reachedTarget).toBe(true);
  });
});

describe("ENG-25 — Weekly Top-3 Bookmarks", () => {
  it("selects last-7-day top 3 bookmarks and falls back to all-time top 3", () => {
    const recent = selectWeeklyTopBookmarkedPosts(
      [
        {
          id: "old",
          body: "Old",
          bookmarks: 90,
          views: 9000,
          publishedAt: new Date(BASE_MS - 15 * DAY_MS).toISOString(),
        },
        {
          id: "w1",
          body: "W1",
          bookmarks: 14,
          views: 1200,
          publishedAt: new Date(BASE_MS - 2 * DAY_MS).toISOString(),
        },
        {
          id: "w2",
          body: "W2",
          bookmarks: 32,
          views: 3400,
          publishedAt: new Date(BASE_MS - 3 * DAY_MS).toISOString(),
        },
      ],
      BASE_MS,
    );
    expect(recent.window).toBe("last_7_days");
    expect(recent.items.map((i) => i.id)).toEqual(["w2", "w1"]);

    const fallback = selectWeeklyTopBookmarkedPosts(
      [
        {
          id: "old",
          body: "Old",
          bookmarks: 55,
          views: 9000,
          publishedAt: new Date(BASE_MS - 20 * DAY_MS).toISOString(),
        },
      ],
      BASE_MS,
    );
    expect(fallback.window).toBe("all_time_fallback");
    expect(selectWeeklyTopBookmarkedPosts([], BASE_MS).window).toBe("empty");
  });
});
