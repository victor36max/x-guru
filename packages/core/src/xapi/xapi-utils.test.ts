import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  buildFollowIntentUrl,
  buildOfflinePublishPack,
  buildPostIntentUrl,
  buildQuoteIntentUrl,
  buildReplyIntentUrl,
  buildSearchIntentUrl,
  createXApiCache,
  getCredentialsStatus,
  importXPostsIntoDb,
  loadLocalCredentials,
  maskSecret,
  parseCsvRows,
  parseXAnalyticsCsv,
  parseXArchiveJson,
  resolveCredentialsPath,
  saveLocalCredentials,
} from "./index.js";

const dbHarness = createTestDbHarness("xguru-xapi-utils-");
const tempDirs: string[] = [];

function makeTempDir(prefix = "xguru-creds-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  dbHarness.cleanup();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("x.com/intent deep-link builders", () => {
  it("builds post, reply, quote, follow, search intents and offline publish packs", () => {
    expect(buildPostIntentUrl({ text: "Hello strangers" })).toBe(
      "https://x.com/intent/tweet?text=Hello+strangers",
    );
    expect(buildPostIntentUrl({ text: "" })).toBe("https://x.com/intent/tweet");
    expect(buildReplyIntentUrl({ inReplyTo: "12345", text: "What are you building?" })).toBe(
      "https://x.com/intent/tweet?text=What+are+you+building%3F&in_reply_to=12345",
    );
    expect(
      buildQuoteIntentUrl({ quotePostUrl: "https://x.com/alice/status/999", text: "3x faster." }),
    ).toContain("url=https%3A%2F%2Fx.com%2Falice%2Fstatus%2F999");
    expect(buildFollowIntentUrl("@DemoBuilder")).toBe(
      "https://x.com/intent/follow?screen_name=demobuilder",
    );
    expect(buildSearchIntentUrl("indie hacker")).toBe("https://x.com/search?q=indie+hacker&f=live");
    expect(buildSearchIntentUrl("indie hacker", false)).toBe("https://x.com/search?q=indie+hacker");

    const pack = buildOfflinePublishPack({
      mainPost: "4 lines.",
      replyText: "https://example.com",
    });
    expect(pack.replyIntentUrl).toContain("example.com");
    expect(buildOfflinePublishPack({ mainPost: "Solo post" }).replyIntentUrl).toBeNull();
  });
});

describe("BYO credentials store in ~/.x-guru/", () => {
  it("saves with 0600 permissions, merges patches, reads env fallback, and masks secrets", () => {
    const dir = makeTempDir();
    expect(resolveCredentialsPath({ dataDir: dir })).toBe(join(dir, "credentials.json"));
    expect(loadLocalCredentials({ dataDir: dir, env: {} }).xapi?.bearerToken).toBeUndefined();

    const savedPath = saveLocalCredentials(
      {
        xapi: { bearerToken: "bearer-secret-9876", oauthAccessToken: "user-tok-5432" },
        byok: { grokApiKey: "xai-1234", openaiApiKey: "sk-9999" },
      },
      { dataDir: dir },
    );
    expect(statSync(savedPath).mode & 0o777).toBe(0o600);
    saveLocalCredentials(
      {
        xapi: { bearerToken: undefined, oauthAccessToken: "user-tok-5432" },
        byok: { grokApiKey: undefined, claudeApiKey: "ant-5555", geminiApiKey: "gem-7777" },
      },
      { dataDir: dir },
    );

    const status = getCredentialsStatus({ dataDir: dir, env: {} });
    expect(status.maskedBearerToken).toBe("••••9876");
    expect(status.maskedUserToken).toBe("••••5432");
    expect(status.byokProvidersConfigured).toStrictEqual(["grok", "claude", "openai", "gemini"]);
    expect(maskSecret("   ")).toBeNull();
    expect(maskSecret("abc")).toBe("••••");

    const envCreds = loadLocalCredentials({
      dataDir: makeTempDir(),
      env: { XGURU_X_BEARER_TOKEN: "env-bearer-1111" },
    });
    expect(envCreds.xapi?.bearerToken).toBe("env-bearer-1111");
  });
});

describe("SQLite X API response cache", () => {
  it("stores, retrieves fresh entries, expires stale entries, purges, and clears", () => {
    const handle = dbHarness.createTestDb();
    const cache = createXApiCache(handle.sqlite);
    const t0 = "2026-12-26T10:00:00.000Z";
    const t5m = "2026-12-26T10:05:00.000Z";
    const t20m = "2026-12-26T10:20:00.000Z";

    cache.set("GET:/users/by/username/max", "/users/by/username/max", { id: "42" }, 200, 600, t0);
    expect(cache.hasFresh("GET:/users/by/username/max", t5m)).toBe(true);
    expect(cache.get<{ id: string }>("GET:/users/by/username/max", t5m)?.payload.id).toBe("42");
    expect(cache.stats(t5m)).toStrictEqual({ totalEntries: 1, freshEntries: 1, expiredEntries: 0 });
    expect(cache.get("GET:/users/by/username/max", t20m)).toBeNull();
    expect(cache.purgeExpired(t20m)).toBe(1);
    cache.set("k2", "/ep", { ok: true }, 200, 600, t0);
    expect(cache.clear()).toBe(1);
  });
});

describe("CSV & X Archive offline importer", () => {
  it("parses RFC 4180 multiline X Analytics CSV and deduplicates on re-import", () => {
    const csv = [
      "\uFEFFPost id,Date,Post text,Impressions,Likes,Bookmarks,Shares,New follows,Replies,Reposts,Profile visits",
      '1001,2026-12-20T12:00:00Z,"Don\'t buy a crib.\nUse a floor mattress, ""trust me"".",12500,320,410,55,48,29,18,140',
      '1002,2026-12-21T12:00:00Z,"@someone thanks",50,1,0,0,0,0,0,0',
    ].join("\r\n");

    expect(parseCsvRows(csv)).toHaveLength(3);
    const records = parseXAnalyticsCsv(csv);
    expect(records).toHaveLength(2);
    expect(records[0]?.body).toContain('"trust me"');

    const handle = dbHarness.createTestDb();
    const first = importXPostsIntoDb(handle, records);
    expect(first).toMatchObject({ importedCount: 1, updatedCount: 0, skippedRepliesCount: 1 });

    const firstRecord = records[0];
    expect(firstRecord).toBeDefined();
    const second = importXPostsIntoDb(handle, [{ ...firstRecord!, views: 25_000 }]);
    expect(second).toMatchObject({ importedCount: 0, updatedCount: 1 });
    expect(second.posts[0]?.views).toBe(25_000);
  });

  it("parses X Archive tweets.js wrapper and empty input", () => {
    const archiveJs = `window.YTD.tweets.part0 = [
      { "tweet": { "id_str": "2001", "full_text": "10 SQLite lessons.", "created_at": "Mon Dec 21 10:00:00 +0000 2026", "favorite_count": "120" } },
      { "tweet": { "id_str": "2002", "full_text": "@peer hi", "in_reply_to_status_id_str": "1999", "created_at": "Mon Dec 21 11:00:00 +0000 2026" } }
    ];`;
    const parsed = parseXArchiveJson(archiveJs);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ xPostId: "2001", likes: 120, isReply: false });
    expect(parsed[1]?.isReply).toBe(true);
    expect(parseXArchiveJson("")).toStrictEqual([]);
  });
});
