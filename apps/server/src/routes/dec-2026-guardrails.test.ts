import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { X_UNDER_THE_HOOD_URL } from "@x-guru/core";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createServerContext } from "../context.js";
import { jsonReq, readJsonObj } from "./test-utils.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-dec2026-routes-"));
  tempDirs.push(dir);
  return dir;
}

function seedProfileAndPosts(ctx: ReturnType<typeof createServerContext>): string {
  const db = ctx.getDb();
  db.repos.profile.updateProfile({
    handle: "builder",
    bio: "Sharing notes on SQLite. https://bit.ly/test-bio",
    followingCount: 120,
    followerCount: 80,
  });
  db.repos.vault.createIntroVersion({
    line1Number: "I'm 31",
    line2Role: "Solo builder",
    line3Splinter: "Shipping tools at https://t.co/pinned123",
    line4Who: "Meet builders",
    durationSec: 45,
    isPinned: true,
  });
  db.repos.engagement.upsertCrmContact({ handle: "peer1", isMutual: true });
  db.repos.engagement.upsertCrmContact({ handle: "peer2", isMutual: true });
  const post1 = db.repos.posts.createScratchPost({ body: "Bookmarkable post A" });
  db.repos.posts.publishPost(post1.id, { publishedAt: "2026-12-25T10:00:00.000Z" });
  db.repos.posts.updatePostMetrics(post1.id, { views: 1500, bookmarks: 28, likes: 40 });
  return post1.id;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  }
});

describe("ENG-25 Server Routes — Profile, Health, Today, CRM", () => {
  it("exposes Under the Hood link, bad-link scan, Circle of 50, and top bookmarks", async () => {
    const fixedNow = new Date("2026-12-27T12:00:00.000Z");
    const ctx = createServerContext({ dataDir: makeTempDir(), now: () => fixedNow });
    const app = createApp(ctx);
    try {
      const postId = seedProfileAndPosts(ctx);
      const profileBody = await readJsonObj(await app.request(jsonReq("/api/profile", "GET")));
      expect(profileBody).toMatchObject({
        mutualCircle: { mutualCount: 2, target: 50 },
        linkScan: { severity: "pinned_label_risk", hasBioRisk: true },
      });
      expect(String(profileBody["pinnedPostText"])).toContain("https://t.co/pinned123");

      const auditBody = await readJsonObj(
        await app.request(jsonReq("/api/vault/profile-audit", "POST", {})),
      );
      expect(auditBody).toMatchObject({
        linkScan: { severity: "pinned_label_risk", hasBioRisk: true },
      });
      expect(String(auditBody["mutualDensityWarning"])).toContain("Low mutual density");

      const healthRes = await app.request(jsonReq("/api/lab/health", "GET"));
      expect(await healthRes.json()).toMatchObject({
        underTheHoodUrl: X_UNDER_THE_HOOD_URL,
        linkScan: { severity: "pinned_label_risk" },
      });

      const todayRes = await app.request(jsonReq("/api/today", "GET"));
      expect(await todayRes.json()).toMatchObject({
        mutualCircle: { mutualCount: 2, target: 50 },
        topBookmarks: { window: "last_7_days", items: [{ id: postId }] },
      });

      const crmRes = await app.request(jsonReq("/api/radar/crm", "GET"));
      expect(await crmRes.json()).toMatchObject({ mutualCircle: { mutualCount: 2 } });

      const topBmRes = await app.request(jsonReq("/api/posts/top-bookmarks", "GET"));
      expect(await topBmRes.json()).toMatchObject({ items: [{ id: postId }] });
    } finally {
      ctx.close();
    }
  });
});

describe("ENG-25 Server Routes — Quotes & Anti-Pod", () => {
  it("flags crowded quotes and anti-engagement-pod flatlines", async () => {
    const fixedNow = new Date("2026-12-27T12:00:00.000Z");
    const ctx = createServerContext({ dataDir: makeTempDir(), now: () => fixedNow });
    const app = createApp(ctx);
    try {
      const quoteRes = await app.request(
        jsonReq("/api/radar/quote-coach", "POST", {
          quoteText: "No, our startup paid $4,200/mo on cloud before switching to SQLite.",
          sourceAgeMinutes: 30,
          sourceIsClimbing: true,
          topic: "startups",
          sourceQuotesCount: 65,
        }),
      );
      expect(await quoteRes.json()).toMatchObject({
        validation: { sourceDeduplicationWarning: { saturated: true } },
      });

      const stallBody = await readJsonObj(
        await app.request(
          jsonReq("/api/lab/stall-diagnosis", "POST", {
            lockedShape: "list",
            daysSinceStallDetected: 3,
            directLinkLikesSuspected: true,
          }),
        ),
      );
      expect(String(stallBody["engagementPodWarning"])).toContain("no ranking impact");

      const repairRes = await app.request(
        jsonReq("/api/lab/repair/diagnose", "POST", {
          medianViews: 150,
          rapidDirectLinkLikesFlatline: true,
        }),
      );
      expect(await repairRes.json()).toMatchObject({
        engagementPodDiagnosis: { detected: true },
      });
    } finally {
      ctx.close();
    }
  });
});

describe("ENG-25 Server Routes — 3-Tries Resurrection", () => {
  it("enforces 3-tries resurrection and 7-day cooldown on /api/posts/:id/resurrect", async () => {
    const fixedNow = new Date("2026-12-27T12:00:00.000Z");
    const ctx = createServerContext({ dataDir: makeTempDir(), now: () => fixedNow });
    const app = createApp(ctx);
    try {
      const db = ctx.getDb();
      const post = db.repos.posts.createScratchPost({ body: "Quiet post line 1\nSecond line" });
      db.repos.posts.publishPost(post.id, { publishedAt: "2026-12-10T10:00:00.000Z" });
      db.repos.posts.updatePost(post.id, { isResurrectionCandidate: true });

      const res1 = await app.request(
        jsonReq(`/api/posts/${post.id}/resurrect`, "POST", {
          mode: "new_hook",
          customFirstLine: "Fresh hook line 1",
        }),
      );
      expect(res1.status).toBe(201);
      expect(await res1.json()).toMatchObject({ attemptNumber: 1, maxAttempts: 3 });

      const resCooldown = await app.request(
        jsonReq(`/api/posts/${post.id}/resurrect`, "POST", { mode: "verbatim" }),
      );
      expect(resCooldown.status).toBe(400);
    } finally {
      ctx.close();
    }
  });
});
