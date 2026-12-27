import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  DAY_MS,
  ENGAGEMENT_POD_RULE,
  RESURRECTION_MAX_TRIES,
  computeNextRetrySchedule,
  diagnoseRepairRows,
  evaluateResurrectionCandidate,
  evaluateStallDiagnosis,
} from "../index.js";
import { searchPlaybook } from "../playbook/index.js";

const BASE_MS = Date.UTC(2026, 11, 27, 12, 0, 0);
const harness = createTestDbHarness("xguru-dec2026-res-");
const extraTempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-dec2026-pb-"));
  extraTempDirs.push(dir);
  return dir;
}

afterEach(() => {
  harness.cleanup();
  while (extraTempDirs.length > 0) {
    const dir = extraTempDirs.pop();
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  }
});

describe("ENG-25 — 3-Tries Rule Resurrection Rules", () => {
  it("evaluates cooldown and max_tries_exhausted in rules", () => {
    expect(computeNextRetrySchedule(BASE_MS, 0).nextRetryCount).toBe(1);
    const cooling = evaluateResurrectionCandidate(
      {
        id: "p-cool",
        publishedAtMs: BASE_MS - 10 * DAY_MS,
        views: 450,
        gatePassed: true,
        retryCount: 1,
        nextRetryAtMs: BASE_MS + 4 * DAY_MS,
      },
      BASE_MS,
    );
    expect(cooling.reason).toBe("cooldown_active");
    expect(cooling.attemptNumber).toBe(2);

    const exhausted = evaluateResurrectionCandidate(
      {
        id: "p-done",
        publishedAtMs: BASE_MS - 30 * DAY_MS,
        views: 450,
        gatePassed: true,
        retryCount: RESURRECTION_MAX_TRIES,
        nextRetryAtMs: BASE_MS - DAY_MS,
      },
      BASE_MS,
    );
    expect(exhausted.reason).toBe("max_tries_exhausted");
    expect(exhausted.retriesRemaining).toBe(0);
  });
});

describe("ENG-25 — 3-Tries Rule SQLite Repository", () => {
  it("enforces Attempt 1/3 -> 2/3 -> 3/3 and 7-day cooldown in SQLite repo", () => {
    const db = harness.createTestDb();
    const post = db.repos.posts.createScratchPost({ body: "Old line 1\nBody detail" });
    db.repos.posts.updatePost(post.id, { isResurrectionCandidate: true });
    const try1 = db.repos.posts.recordResurrectionRetry(post.id, {
      mode: "new_hook",
      customFirstLine: "Sharper line 1",
      nowIso: new Date(BASE_MS).toISOString(),
    });
    expect(try1.attemptNumber).toBe(1);
    expect(try1.retryPost.body).toBe("Sharper line 1\nBody detail");
    expect(() =>
      db.repos.posts.recordResurrectionRetry(post.id, {
        mode: "verbatim",
        nowIso: new Date(BASE_MS + 2 * DAY_MS).toISOString(),
      }),
    ).toThrow(/7-day retry cooldown/u);

    const try2 = db.repos.posts.recordResurrectionRetry(post.id, {
      mode: "verbatim",
      nowIso: new Date(BASE_MS + 8 * DAY_MS).toISOString(),
    });
    expect(try2.attemptNumber).toBe(2);

    const try3 = db.repos.posts.recordResurrectionRetry(post.id, {
      mode: "new_hook",
      nowIso: new Date(BASE_MS + 16 * DAY_MS).toISOString(),
    });
    expect(try3.attemptNumber).toBe(3);
    expect(try3.sourcePost.isResurrectionCandidate).toBe(false);
    expect(() =>
      db.repos.posts.recordResurrectionRetry(post.id, {
        mode: "verbatim",
        nowIso: new Date(BASE_MS + 25 * DAY_MS).toISOString(),
      }),
    ).toThrow(/3\/3 resurrection attempts/u);
  });
});

describe("ENG-25 — Anti-Engagement-Pod Diagnostics & Playbook", () => {
  it("flags direct-link likes in stall, repair, and playbook search", () => {
    const stall = evaluateStallDiagnosis({
      lockedShape: "list",
      daysSinceStallDetected: 2,
      previousTwoWeekImpressions: 50_000,
      previousTwoWeekFollows: 60,
      currentTwoWeekImpressions: 40_000,
      currentTwoWeekFollows: 45,
      newTopicTests: [],
      directLinkLikesSuspected: true,
    });
    expect(stall.engagementPodWarning).toContain("no ranking impact");
    expect(stall.engagementPodWarning).toContain("pre-test 3 hooks before posting");

    const repair = diagnoseRepairRows({
      medianViews: 300,
      rapidDirectLinkLikesFlatline: true,
    });
    expect(repair.engagementPodDiagnosis?.detected).toBe(true);
    expect(repair.engagementPodDiagnosis?.rule).toBe(ENGAGEMENT_POD_RULE);
    expect(
      searchPlaybook("engagement-pods", { dataDir: makeTempDir() }).totalMatches,
    ).toBeGreaterThan(0);
  });
});
