import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "@x-guru/core/db";
import type { ServerSseEvent } from "@x-guru/server";
import { expect } from "vitest";
import { runCli } from "./index.js";

export const FIXED_NOW = (): Date => new Date("2026-12-27T10:00:00.000Z");

export function createTempDataDir(prefix = "xguru-cli-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function cleanupTempDataDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJsonObject(stdout: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(stdout);
  if (!isPlainObject(parsed)) {
    throw new TypeError(`Expected JSON object stdout, received: ${stdout}`);
  }
  return parsed;
}

export function getArrayLength(obj: Record<string, unknown>, key: string): number {
  const val = obj[key];
  return Array.isArray(val) ? val.length : -1;
}

export function getNestedId(obj: Record<string, unknown>, key: string): string {
  const nested = obj[key];
  if (!isPlainObject(nested)) {
    throw new TypeError(`Expected object at "${key}"`);
  }
  const id = nested["id"];
  if (typeof id !== "string") {
    throw new TypeError(`Expected string id at "${key}.id"`);
  }
  return id;
}

export async function execCliJson(
  dataDir: string,
  args: readonly string[],
): Promise<Record<string, unknown>> {
  const res = await runCli(["--json", "--data-dir", dataDir, ...args], { now: FIXED_NOW });
  expect(res.exitCode, `CLI failed for [${args.join(" ")}]: ${res.stderr}`).toBe(0);
  return parseJsonObject(res.stdout);
}

export async function execCliHuman(dataDir: string, args: readonly string[]): Promise<string> {
  const res = await runCli(["--data-dir", dataDir, ...args], { now: FIXED_NOW });
  expect(res.exitCode, `CLI human failed for [${args.join(" ")}]: ${res.stderr}`).toBe(0);
  return res.stdout;
}

export function seedPublishedPosts(dataDir: string): { firstId: string; secondId: string } {
  const db = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
  try {
    const pillars = db.repos.profile.setTopicPillars([
      { slot: 1, label: "SQLite", category: "arguing" },
    ]);
    const topicPillarId = pillars[0]?.id ?? null;
    const allTrue = {
      strangerLegible: true,
      stopForLineOne: true,
      clearSendability: true,
      onlyIKnowDetail: true,
      stayAndAnswerTwoHours: true,
    };
    const p1 = db.repos.posts.createScratchPost({
      kind: "original",
      shape: "list",
      topicPillarId,
      body: "Published baseline post #1 with concrete numbers: $29/mo.",
    });
    db.repos.posts.recordFiveChecksGate(p1.id, allTrue, true);
    db.repos.posts.publishPost(p1.id, { publishedAt: "2026-12-21T10:00:00.000Z" });
    db.repos.posts.updatePostMetrics(p1.id, { views: 120, bookmarks: 5, followsAttributed: 2 });

    const p2 = db.repos.posts.createScratchPost({
      kind: "original",
      shape: "list",
      topicPillarId,
      body: "Published breakout post #2: 10 SQLite tricks that cut cloud bills 90%.",
    });
    db.repos.posts.recordFiveChecksGate(p2.id, allTrue, true);
    db.repos.posts.publishPost(p2.id, { publishedAt: "2026-12-27T08:30:00.000Z" });
    db.repos.posts.updatePostMetrics(p2.id, { views: 2500, bookmarks: 120, followsAttributed: 14 });
    return { firstId: p1.id, secondId: p2.id };
  } finally {
    db.close();
  }
}

export function waitForExternalDbEvent(
  events: readonly ServerSseEvent[],
  timeoutMs = 1000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  return new Promise<boolean>((resolve) => {
    const poll = (): void => {
      const found = events.some(
        (evt) => evt.event === "db.changed" && evt.data["source"] === "external_sqlite_process",
      );
      if (found || Date.now() >= deadline) {
        resolve(found);
        return;
      }
      setTimeout(poll, 25);
    };
    poll();
  });
}
