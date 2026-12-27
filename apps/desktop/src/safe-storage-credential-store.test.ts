import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  type AsyncSafeStorageAdapter,
  DESKTOP_AUTH_ENC_FILENAME,
  type SyncSafeStorageAdapter,
  createSafeStorageCredentialStore,
} from "./safe-secrets.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createFakeAsyncSafeStorage() {
  const state = { encryptCount: 0, shouldReEncrypt: false };
  const adapter: AsyncSafeStorageAdapter = {
    isAsyncEncryptionAvailable: () => Promise.resolve(true),
    encryptStringAsync: (plain) => {
      state.encryptCount += 1;
      return Promise.resolve(Buffer.from(`sealed:${String(state.encryptCount)}:${plain}`, "utf8"));
    },
    decryptStringAsync: (buf) =>
      Promise.resolve({
        shouldReEncrypt: state.shouldReEncrypt,
        result: buf.toString("utf8").split(":").slice(2).join(":"),
      }),
  };
  return { adapter, state };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("SafeStorageCredentialStore async Keychain persistence", () => {
  it("encrypts credentials to auth.enc.json (0o600), serializes modify(), and rotates keys", async () => {
    const dataDir = createTempDir("xguru-auth-enc-");
    const { adapter, state } = createFakeAsyncSafeStorage();
    const store = createSafeStorageCredentialStore({ dataDir, safeStorage: adapter });

    expect(await store.list()).toStrictEqual([]);
    expect(await store.read("anthropic")).toBeUndefined();

    await store.modify("anthropic", () =>
      Promise.resolve({
        type: "oauth",
        access: "access_secret_token",
        refresh: "refresh_secret_token",
        expires: 1_900_000_000_000,
      }),
    );

    const encPath = join(dataDir, DESKTOP_AUTH_ENC_FILENAME);
    expect(statSync(encPath).mode & 0o777).toBe(0o600);
    const rawDisk = readFileSync(encPath, "utf8");
    expect(rawDisk).not.toContain("access_secret_token");
    expect(rawDisk).not.toContain("refresh_secret_token");

    const kept = await store.modify("anthropic", async (): Promise<undefined> => {
      await Promise.resolve();
    });
    expect(kept).toMatchObject({ type: "oauth", access: "access_secret_token" });

    await Promise.all([
      store.modify("groq", () => Promise.resolve({ type: "api_key", key: "gsk_concurrent_1" })),
      store.modify("openai", () => Promise.resolve({ type: "api_key", key: "sk_concurrent_2" })),
    ]);
    expect((await store.list()).map((c) => c.providerId).toSorted()).toStrictEqual([
      "anthropic",
      "groq",
      "openai",
    ]);

    state.shouldReEncrypt = true;
    const beforeRotate = state.encryptCount;
    expect(await store.read("groq")).toStrictEqual({ type: "api_key", key: "gsk_concurrent_1" });
    expect(state.encryptCount).toBe(beforeRotate + 1);
  });
});

describe("SafeStorageCredentialStore delete, abort & corrupt recovery", () => {
  it("handles delete(), AbortSignal cancellation, and corrupt files gracefully", async () => {
    const dataDir = createTempDir("xguru-auth-edge-");
    const { adapter } = createFakeAsyncSafeStorage();
    const store = createSafeStorageCredentialStore({ dataDir, safeStorage: adapter });

    await store.modify("groq", () => Promise.resolve({ type: "api_key", key: "gsk_1" }));
    await store.delete("groq");
    expect(await store.read("groq")).toBeUndefined();

    const abort = new AbortController();
    abort.abort();
    await expect(store.read("groq", { signal: abort.signal })).rejects.toThrow("aborted");

    writeFileSync(join(dataDir, DESKTOP_AUTH_ENC_FILENAME), "{corrupt json", "utf8");
    expect(await store.list()).toStrictEqual([]);
  });
});

describe("SafeStorageCredentialStore sync API & FileCredentialStore fallback", () => {
  it("supports sync safeStorage API and falls back to auth.json when unavailable", async () => {
    const dataDir = createTempDir("xguru-auth-fallback-");
    let available = true;
    const syncStorage: SyncSafeStorageAdapter = {
      isEncryptionAvailable: () => available,
      encryptString: (plain) => Buffer.from(`sync:${plain}`, "utf8"),
      decryptString: (buf) => buf.toString("utf8").replace(/^sync:/u, ""),
    };

    const store = createSafeStorageCredentialStore({ dataDir, safeStorage: syncStorage });
    await store.modify("xai", () => Promise.resolve({ type: "api_key", key: "xai_enc_key" }));
    expect(await store.read("xai")).toStrictEqual({ type: "api_key", key: "xai_enc_key" });

    available = false;
    await store.modify("xai", () => Promise.resolve({ type: "api_key", key: "xai_fallback_key" }));
    expect(await store.read("xai")).toStrictEqual({ type: "api_key", key: "xai_fallback_key" });
    expect((await store.list()).map((c) => c.providerId)).toStrictEqual(["xai"]);
    expect(readFileSync(join(dataDir, "auth.json"), "utf8")).toContain("xai_fallback_key");
    await store.delete("xai");
    expect(await store.read("xai")).toBeUndefined();
  });
});
