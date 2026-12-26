import { startServer } from "@x-guru/server/server";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isQuickCapturePayload, submitQuickCaptureToServer } from "./quick-capture-service.js";
import {
  type AsyncSafeStorageAdapter,
  DESKTOP_SECRETS_FILENAME,
  createDesktopSafeSecretsStore,
} from "./safe-secrets.js";
import {
  createLocalServerMonitor,
  createSseFrameAccumulator,
  fetchDesktopLiveState,
} from "./sse-monitor.js";
import type { DesktopLiveState } from "./types.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function routeMockFetch(url: string | URL | Request): Promise<Response> {
  const target = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
  if (target.includes("/api/events/snapshot")) {
    return Promise.resolve(
      Response.json({
        timestamp: "2026-12-27T10:00:00.000Z",
        xApiEnabled: false,
        activeAuditions: [],
        breakoutAlerts: [],
        dailyReplyCap: { replyDate: "2026-12-27", count: 3, capStatus: "ok" },
        expiredScratchCount: 0,
      }),
    );
  }
  if (target.includes("/api/profile")) {
    return Promise.resolve(Response.json({ profile: { offlineAnchor: "Read with kids" } }));
  }
  if (target.includes("status=spaced_queue")) {
    return Promise.resolve(
      Response.json({
        posts: [
          null,
          {
            id: "sq-1",
            body: "Queued post",
            scheduledFor: "2026-12-27T12:00:00.000Z",
            gatePassed: true,
          },
        ],
      }),
    );
  }
  return Promise.resolve(Response.json({}));
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("SSE parser", () => {
  it("parses chunked SSE frames including comments and multiline data", () => {
    const acc = createSseFrameAccumulator();
    expect(acc.push(": heartbeat\n\n")).toStrictEqual([]);
    expect(acc.push('id: 1\nevent: audition.update\ndata: {"postId":')).toStrictEqual([]);
    const frames = acc.push('"p1"}\ndata: line2\n\n');
    expect(frames).toStrictEqual([
      { id: "1", event: "audition.update", data: '{"postId":"p1"}\nline2' },
    ]);
    acc.reset();
    expect(acc.push("event: db.changed\ndata: {}\r\n\r\n")).toHaveLength(1);
  });
});

describe("SSE error handling & live parsing", () => {
  it("handles HTTP errors, invalid snapshots, spaced queue parsing, and SSE disconnects", async () => {
    const badFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response("err", { status: 500 })),
    );
    await expect(fetchDesktopLiveState("http://127.0.0.1:1", badFetch)).rejects.toThrow(
      "Snapshot fetch failed",
    );

    const invalidFetch = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ wrong: true })));
    await expect(fetchDesktopLiveState("http://127.0.0.1:1", invalidFetch)).rejects.toThrow(
      "Invalid snapshot",
    );

    const parsed = await fetchDesktopLiveState(
      "http://127.0.0.1:1",
      vi.fn<typeof fetch>(routeMockFetch),
    );
    expect(parsed.offlineAnchor).toBe("Read with kids");
    expect(parsed.spacedQueue).toHaveLength(1);

    const errors: unknown[] = [];
    const monitor = createLocalServerMonitor({
      baseUrl: "http://127.0.0.1:1",
      fetchFn: vi.fn<typeof fetch>(() => Promise.reject(new Error("ECONNREFUSED"))),
      reconnectDelayMs: 25,
      onState: () => {},
      onError: (err) => {
        errors.push(err);
      },
    });
    expect(await monitor.refreshNow()).toBeNull();
    monitor.start();
    await vi.waitFor(() => {
      expect(errors.length).toBeGreaterThanOrEqual(2);
    });
    monitor.stop();
  });
});

describe("Live SSE loopback server sync", () => {
  it("syncs live state via SSE and submits Quick Capture against a real server", async () => {
    const started = await startServer({
      hostname: "127.0.0.1",
      port: 0,
      contextOptions: { dataDir: createTempDir("xguru-desktop-sse-") },
    });
    const baseUrl = `http://127.0.0.1:${String(started.port)}`;
    try {
      const states: DesktopLiveState[] = [];
      let connected = false;
      const monitor = createLocalServerMonitor({
        baseUrl,
        reconnectDelayMs: 50,
        onState: (next) => {
          states.push(next);
        },
        onConnectionChange: (isConn) => {
          connected = isConn;
        },
      });
      monitor.start();
      await vi.waitFor(() => {
        expect(connected).toBe(true);
        expect(states.length).toBeGreaterThanOrEqual(1);
      });
      const lineRes = await submitQuickCaptureToServer(baseUrl, {
        target: "tomorrow_line",
        line: "Why 90% of builder intros fail in 2 seconds",
      });
      expect(lineRes).toMatchObject({ ok: true, tomorrowLinesCount: 1 });
      const storyRes = await submitQuickCaptureToServer(baseUrl, {
        target: "story_bank",
        title: "First 200-view audition",
        rawNote: "Answered 8 replies.",
        sharpDetail: "8 replies",
        onlyIKnowFact: "Median jumped to 640",
      });
      expect(storyRes.ok).toBe(true);
      await vi.waitFor(() => {
        expect(states.some((s) => s.sprint?.tomorrowLinesCount === 1)).toBe(true);
      });
      monitor.stop();
      expect(connected).toBe(false);
    } finally {
      await started.close();
    }
  });
});

describe("Quick-capture validation", () => {
  it("validates quick-capture payloads and handles empty inputs and server errors", async () => {
    expect(isQuickCapturePayload({ target: "draft", body: "nope" })).toBe(false);
    expect(isQuickCapturePayload(null)).toBe(false);
    expect(isQuickCapturePayload({ target: "tomorrow_line", line: "ok" })).toBe(true);

    expect(
      (
        await submitQuickCaptureToServer("http://127.0.0.1:1", {
          target: "tomorrow_line",
          line: " ",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await submitQuickCaptureToServer("http://127.0.0.1:1", {
          target: "story_bank",
          title: "",
          rawNote: "n",
          sharpDetail: "",
          onlyIKnowFact: "",
        })
      ).ok,
    ).toBe(false);

    const failFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ error: "Server busy" }, { status: 503 })),
    );
    expect(
      (
        await submitQuickCaptureToServer(
          "http://127.0.0.1:1",
          { target: "tomorrow_line", line: "Line" },
          failFetch,
        )
      ).message,
    ).toBe("Server busy");
    expect(
      (
        await submitQuickCaptureToServer(
          "http://127.0.0.1:1",
          { target: "story_bank", title: "T", rawNote: "N", sharpDetail: "", onlyIKnowFact: "" },
          failFetch,
        )
      ).message,
    ).toBe("Server busy");
  });
});

describe("Electron 45 async safeStorage", () => {
  it("encrypts, decrypts, re-encrypts rotated secrets, and enforces 0o600 permissions", async () => {
    const dataDir = createTempDir("xguru-safe-secrets-");
    let available = true;
    let shouldReEncrypt = false;
    let encryptCount = 0;

    const adapter: AsyncSafeStorageAdapter = {
      isAsyncEncryptionAvailable: () => Promise.resolve(available),
      encryptStringAsync: (plain) => {
        encryptCount += 1;
        return Promise.resolve(Buffer.from(`enc:${String(encryptCount)}:${plain}`, "utf8"));
      },
      decryptStringAsync: (encrypted) =>
        Promise.resolve({
          shouldReEncrypt,
          result: encrypted.toString("utf8").split(":").slice(2).join(":"),
        }),
    };

    const store = createDesktopSafeSecretsStore({ dataDir, safeStorage: adapter });
    expect((await store.getStatus()).keyNames).toStrictEqual([]);
    await expect(store.setSecret("   ", "val")).rejects.toThrow("Secret name must not be empty.");

    expect(await store.setSecret("xapi_bearer", "tok_secret_123")).toBe(true);
    expect(statSync(join(dataDir, DESKTOP_SECRETS_FILENAME)).mode & 0o777).toBe(0o600);
    expect(await store.getSecret("xapi_bearer")).toBe("tok_secret_123");
    expect(await store.getSecret("missing")).toBeNull();

    shouldReEncrypt = true;
    const beforeCount = encryptCount;
    expect(await store.getSecret("xapi_bearer")).toBe("tok_secret_123");
    expect(encryptCount).toBe(beforeCount + 1);
    expect(await store.deleteSecret("xapi_bearer")).toBe(true);
    expect(await store.deleteSecret("xapi_bearer")).toBe(false);

    available = false;
    expect(await store.setSecret("byok", "key")).toBe(false);
    writeFileSync(join(dataDir, DESKTOP_SECRETS_FILENAME), "{bad json", "utf8");
    expect((await store.getStatus()).keyNames).toStrictEqual([]);
  });
});
