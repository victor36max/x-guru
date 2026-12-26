import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDataDir,
  createTempDataDir,
  execCliHuman,
  execCliJson,
  getArrayLength,
  getNestedId,
  seedPublishedPosts,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDataDir("xguru-cli-lab-");
  cleanups.push(() => {
    cleanupTempDataDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("@x-guru/cli S/F audit & profile funnel", () => {
  it("runs S/F audit from DB, file, and inline text plus profile audit & funnel", async () => {
    const dir = makeDir();
    seedPublishedPosts(dir);
    expect((await execCliJson(dir, ["audit", "sf"]))["total"]).toBe(2);
    const sfFile = join(dir, "posts.txt");
    writeFileSync(sfFile, "Concrete post $50\n\nExcited to share update", "utf8");
    expect((await execCliJson(dir, ["audit", "sf", "--file", sfFile]))["total"]).toBe(2);
    expect((await execCliJson(dir, ["audit", "sf", "Inline post 100"]))["total"]).toBe(1);
    const audit = await execCliJson(dir, [
      "profile",
      "audit",
      "--bio",
      "Sharing daily SQLite charts.",
      "--face",
      "true",
      "--reader-bio",
      "true",
      "--pinned",
      "true",
      "--top-five",
      "true",
    ]);
    expect(audit["total"]).toBe(4);
    expect((await execCliJson(dir, ["profile", "audit"]))["total"]).toBe(4);
    expect((await execCliJson(dir, ["profile", "funnel"]))["conversionsCount"]).toBe(0);
  });
});

describe("@x-guru/cli health, shadowban & monetization", () => {
  it("runs 5-number health check, shadowban audit & monetization status", async () => {
    const dir = makeDir();
    seedPublishedPosts(dir);
    expect((await execCliJson(dir, ["health", "check"]))["saved"]).toBeNull();
    const health = await execCliJson(dir, [
      "health",
      "check",
      "--median-views",
      "700",
      "--engagement-pct",
      "3.5",
      "--non-follower-replies",
      "--profile-visits",
      "120",
      "--prev-profile-visits",
      "90",
      "--new-followers",
      "20",
      "--prev-new-followers",
      "12",
      "--save",
    ]);
    expect(health["saved"]).not.toBeNull();
    expect((await execCliJson(dir, ["shadowban", "audit"]))["status"]).toBe("clear");
    const sb = await execCliJson(dir, [
      "shadowban",
      "audit",
      "--triggers",
      "bulk_unsolicited_replies_mentions_dms",
    ]);
    expect(sb["status"]).toBeDefined();
    expect((await execCliJson(dir, ["monetization", "status"]))["readiness"]).toBeDefined();
    const mon = await execCliJson(dir, ["monetization", "status", "--impressions-90d", "120000"]);
    expect(mon["readiness"]).toBeDefined();
  });
});

describe("@x-guru/cli batch, matrix, stall & repair", () => {
  it("runs batch status/retro, matrix status, stall diagnosis & repair diagnose", async () => {
    const dir = makeDir();
    expect((await execCliJson(dir, ["batch", "retro"]))["batch"]).toBeNull();
    seedPublishedPosts(dir);
    expect((await execCliJson(dir, ["batch", "status"]))["totalPublished"]).toBe(2);
    expect(getArrayLength(await execCliJson(dir, ["batch", "retro"]), "topOutliers")).toBe(2);
    expect(
      getArrayLength(await execCliJson(dir, ["batch", "retro", "--batch", "1"]), "topOutliers"),
    ).toBe(2);
    expect((await execCliJson(dir, ["matrix", "status", "--days", "14"]))["winner"]).toBeDefined();
    expect((await execCliJson(dir, ["diagnose", "stall"]))["state"]).toBeDefined();
    const stallArgs = [
      "diagnose",
      "stall",
      "--shape",
      "list",
      "--days",
      "9",
      "--topic-tests",
      JSON.stringify([{ topic: "SQLite", postCount: 3, medianViews: 90, succeeded: false }]),
    ];
    expect((await execCliJson(dir, stallArgs))["state"]).toBeDefined();
    expect(
      (await execCliJson(dir, ["repair", "diagnose", "--median-views", "110"]))["primaryMatch"],
    ).toBeDefined();
  });
});

describe("@x-guru/cli experiments lifecycle", () => {
  it("starts, logs, completes & aborts 10-post one-variable experiments", async () => {
    const dir = makeDir();
    const { firstId } = seedPublishedPosts(dir);
    const started = await execCliJson(dir, [
      "experiment",
      "start",
      "--repair-key",
      "under_200_views",
      "--hypothesis",
      "Sharper numbers",
      "--variable",
      "Line 1 number",
      "--shape",
      "list",
    ]);
    const expId = getNestedId(started, "experiment");
    expect((await execCliJson(dir, ["experiment", "status"]))["active"]).toMatchObject({
      id: expId,
    });
    expect((await execCliJson(dir, ["experiment", "log", firstId]))["experiment"]).toMatchObject({
      postsCounted: 1,
    });
    const completed = await execCliJson(dir, [
      "experiment",
      "log",
      "--complete",
      "--after-median",
      "450",
    ]);
    expect(completed["experiment"]).toMatchObject({ status: "completed" });
    await execCliJson(dir, [
      "experiment",
      "start",
      "--repair-key",
      "likes_no_replies",
      "--hypothesis",
      "Ask question",
      "--variable",
      "Closer",
    ]);
    expect((await execCliJson(dir, ["experiment", "log", "--abort"]))["experiment"]).toMatchObject({
      status: "aborted",
    });
  });
});

describe("@x-guru/cli V2 mining, multiply, resurrect & series", () => {
  it("runs V2 check/mine, 1->5 multiply, self-quote due, resurrect & series start", async () => {
    const dir = makeDir();
    const { firstId } = seedPublishedPosts(dir);
    const commentsFile = join(dir, "comments.txt");
    writeFileSync(commentsFile, "You forgot WAL mode\nThis is wrong because SQLite locks", "utf8");
    expect((await execCliJson(dir, ["v2", "check"]))["breakouts"]).toBeDefined();
    const mined = await execCliJson(dir, [
      "v2",
      "mine",
      firstId,
      "--comments-file",
      commentsFile,
      "--persist",
    ]);
    expect(mined["sourcePostId"]).toBe(firstId);
    expect(getArrayLength(await execCliJson(dir, ["multiply", firstId]), "pivots")).toBe(5);
    const rawMultiply = await execCliJson(dir, ["multiply", "Raw idea", "--shape", "before_after"]);
    expect(getArrayLength(rawMultiply, "pivots")).toBe(5);
    expect(
      getArrayLength(await execCliJson(dir, ["self-quote", "due"]), "posts"),
    ).toBeGreaterThanOrEqual(1);
    expect(
      getArrayLength(await execCliJson(dir, ["queue", "resurrect"]), "eligible"),
    ).toBeGreaterThanOrEqual(1);
    expect(
      await execCliHuman(dir, ["series", "start", "SQLite Series", "--shape", "table"]),
    ).toContain("SQLite Series");
  });
});
