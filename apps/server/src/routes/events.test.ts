import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import type { ServerSseEvent } from "../events-bus.js";
import { delayMs } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestEnv(pollIntervalMs = 50) {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-sse-"));
  const dbPath = join(dir, "xguru.db");
  const dbHandle = openDatabase({ dbPath });
  const now = new Date("2026-12-26T12:00:00.000Z");
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    now: () => now,
    ssePollIntervalMs: pollIntervalMs,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { ...runtime, dbHandle, dbPath, dir };
}

function hasExternalSqliteEvent(events: readonly ServerSseEvent[]): boolean {
  return events.some(
    (e) => e.event === "db.changed" && e.data["source"] === "external_sqlite_process",
  );
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("SSE snapshot & breakout alert events", () => {
  it("computes 2h Audition timers & >=5x breakouts on /snapshot and emits SSE connected frame", async () => {
    const { app, dbHandle, ctx } = createTestEnv(0);

    for (let i = 0; i < 4; i += 1) {
      const p = dbHandle.repos.posts.createScratchPost({ body: `Baseline post ${String(i)}` });
      dbHandle.repos.posts.publishPost(p.id, { publishedAt: "2026-12-26T09:00:00.000Z" });
      dbHandle.repos.posts.updatePostMetrics(p.id, { views: 100 });
    }
    const fresh = dbHandle.repos.posts.createScratchPost({ body: "Fresh audition post" });
    dbHandle.repos.posts.publishPost(fresh.id, { publishedAt: "2026-12-26T11:30:00.000Z" });

    const events: ServerSseEvent[] = [];
    const unsub = ctx.eventBus.subscribe((evt) => {
      events.push(evt);
    });
    const metricsRes = await app.request(
      new Request(`http://localhost/api/posts/${fresh.id}/metrics`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ views: 1500 }),
      }),
    );
    expect(metricsRes.status).toBe(200);
    expect(events.map((e) => e.event)).toContain("breakout.alert");
    unsub();

    const snapRes = await app.request("/api/events/snapshot");
    expect(snapRes.status).toBe(200);
    await expect(snapRes.json()).resolves.toMatchObject({
      xApiEnabled: false,
      activeAuditions: [{ postId: fresh.id }],
      breakoutAlerts: [{ postId: fresh.id, triggered: true }],
    });

    const sseRes = await app.request("/api/events/stream?once=1");
    expect(sseRes.status).toBe(200);
    const sseText = await sseRes.text();
    expect(sseText).toContain("event: connected");
    expect(sseText).toContain(fresh.id);
    expect(ctx.eventBus.subscriberCount()).toBe(0);
  });
});

describe("SSE disconnect cleanup", () => {
  it("unsubscribes cleanly when client aborts a live SSE stream", async () => {
    const { app, ctx } = createTestEnv(0);
    const ac = new AbortController();
    const liveRes = await app.request(
      new Request("http://localhost/api/events/stream", { signal: ac.signal }),
    );
    const reader = liveRes.body?.getReader();
    expect(reader).toBeDefined();
    await reader!.read();
    expect(ctx.eventBus.subscriberCount()).toBe(1);
    ac.abort();
    await reader!.cancel();
    await delayMs(20);
    expect(ctx.eventBus.subscriberCount()).toBe(0);
  });
});

describe("Cross-process SQLite WAL detection", () => {
  it("detects external SQLite WAL writes via PRAGMA data_version while subscribed", async () => {
    const { ctx, dbPath } = createTestEnv(40);
    const externalHandle = openDatabase({ dbPath });
    cleanups.push(() => {
      externalHandle.close();
    });

    const received: ServerSseEvent[] = [];
    const unsubscribe = ctx.eventBus.subscribe((evt) => {
      received.push(evt);
    });
    expect(ctx.eventBus.subscriberCount()).toBe(1);

    externalHandle.repos.posts.createScratchPost({ body: "Written by xguru CLI process" });
    await delayMs(140);
    unsubscribe();
    expect(ctx.eventBus.subscriberCount()).toBe(0);
    expect(hasExternalSqliteEvent(received)).toBe(true);
  });
});
