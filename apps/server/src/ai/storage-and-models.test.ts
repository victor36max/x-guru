import type { AuthContext, OAuthCredential } from "@earendil-works/pi-ai";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  COMPATIBLE_APIS,
  FileCredentialStore,
  buildStandaloneCustomProvider,
  createAiRuntime,
  getApiStreamsForCompatibleApi,
  getOrCreateInstallationDeviceId,
  loadAiDefaults,
  loadModelsJsonFile,
  parseJsonc,
  resolveConfigSecretValue,
  saveAiDefaults,
  saveModelsJsonFile,
  validateCustomProviderConfig,
  validateProviderId,
} from "./index.js";

const tempDirs: string[] = [];

function makeTempDir(prefix = "xguru-ai-store-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeTestAuthContext(): AuthContext {
  return {
    env: (name) => Promise.resolve(name === "CUSTOM_GATEWAY_KEY" ? "env-secret-42" : undefined),
    fileExists: () => Promise.resolve(false),
  };
}

function writeSampleModelsFile(dir: string): void {
  saveModelsJsonFile(dir, {
    providers: {
      ollama: {
        name: "Local Ollama",
        baseUrl: "http://localhost:11434/v1",
        api: "openai-completions",
        models: [{ id: "qwen3:8b", reasoning: true, contextWindow: 65_536, maxTokens: 4096 }],
      },
      proxy: {
        name: "Anthropic Proxy",
        baseUrl: "https://proxy.example.com/v1",
        api: "anthropic-messages",
        apiKey: "$CUSTOM_GATEWAY_KEY",
        authHeader: true,
        headers: { "X-Env": "$CUSTOM_GATEWAY_KEY", "X-Static": "yes", "X-Drop": null },
        models: [
          {
            id: "claude-proxy",
            api: "anthropic-messages",
            reasoning: true,
            input: ["text", "image"],
          },
        ],
      },
      openai: {
        baseUrl: "https://gateway.example.com/v1",
        modelOverrides: { "gpt-4o": { name: "GPT-4o Gateway", maxTokens: 16_384 } },
        models: [{ id: "custom-openai-responses", api: "openai-responses" }],
      },
    },
  });
}

function assertInvalidCustomConfigs(): void {
  const invalidCases: readonly [unknown, RegExp][] = [
    ["not-an-object", /must be an object/u],
    [{ api: "unsupported-api" }, /openai-completions/u],
    [{ baseUrl: 123 }, /must be a string/u],
    [{ baseUrl: "not-a-url" }, /valid URL/u],
    [{ baseUrl: "ftp://bad.example" }, /http:\/\/ or https:\/\//u],
    [{ authHeader: "yes" }, /boolean/u],
    [{ apiKey: 99 }, /string/u],
    [{ headers: "bad" }, /object/u],
    [{ headers: { X: 123 } }, /string or null/u],
    [{ models: "bad" }, /array/u],
    [{ models: ["bad"] }, /object/u],
    [{ models: [{ id: "" }] }, /non-empty id/u],
    [{ models: [{ id: "m1", reasoning: "yes" }] }, /boolean/u],
    [{ models: [{ id: "m1", input: "text" }] }, /array/u],
    [{ models: [{ id: "m1", input: ["audio"] }] }, /Unsupported input modality/u],
    [{ models: [{ id: "m1", cost: "bad" }] }, /cost must be an object/u],
    [{ models: [{ id: "m1", contextWindow: -5 }] }, /non-negative/u],
    [{ models: [{ id: "m1", headers: "bad" }] }, /model headers/u],
    [{ models: [{ id: "m1", headers: { A: 1 } }] }, /must be a string/u],
    [{ models: [{ id: "m1", compat: "bad" }] }, /compat must be an object/u],
    [{ modelOverrides: "bad" }, /object/u],
    [{ modelOverrides: { m1: "bad" } }, /object/u],
    [{ modelOverrides: { m1: { reasoning: "no" } } }, /boolean/u],
  ];
  for (const [payload, pattern] of invalidCases) {
    expect(() => validateCustomProviderConfig(payload)).toThrow(pattern);
  }
}

function createSerializedRefreshTask(
  store: FileCredentialStore,
  onRefresh: () => number,
): Promise<unknown> {
  return store.modify("xai", async (current) => {
    if (current?.type === "oauth" && current.expires > 5000) {
      return current;
    }
    const seq = onRefresh();
    await new Promise((res) => {
      setTimeout(res, 25);
    });
    return {
      type: "oauth",
      access: `fresh-access-${String(seq)}`,
      refresh: `refresh-${String(seq + 1)}`,
      expires: 99_999,
    };
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("JSONC parser", () => {
  it("strips line comments, block comments, and trailing commas while preserving URLs", () => {
    const raw = `{
      // Ollama local endpoint
      "providers": {
        "ollama": {
          /* block comment with https://ignored */
          "baseUrl": "http://localhost:11434/v1",
          "api": "openai-completions",
          "models": [{ "id": "llama3.3", },],
        },
      },
    }`;
    expect(parseJsonc(raw)).toMatchObject({
      providers: { ollama: { baseUrl: "http://localhost:11434/v1", api: "openai-completions" } },
    });
    expect(parseJsonc('{"a": "hello \\"world\\" \\\\ // keep",}')).toStrictEqual({
      a: 'hello "world" \\ // keep',
    });
    expect(parseJsonc("   // empty\n")).toStrictEqual({});
  });
});

describe("Custom provider config validation", () => {
  it("validates custom provider IDs, model configs, and corrupted models.json recovery", () => {
    expect(validateProviderId("my-ollama_1.local")).toBe("my-ollama_1.local");
    expect(() => validateProviderId("../evil")).toThrow(/Provider ID/u);
    assertInvalidCustomConfigs();

    const parsedValid = validateCustomProviderConfig({
      baseUrl: "   ",
      models: [
        {
          id: "m1",
          input: ["text", "text", "image"],
          cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
          headers: { "X-Test": "ok" },
          compat: { supportsStore: false },
        },
      ],
      modelOverrides: {
        "gpt-4o": {
          name: "Custom 4o",
          reasoning: true,
          input: ["text"],
          contextWindow: 128_000,
          maxTokens: 4096,
          cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
          headers: { "X-O": "1" },
          compat: { supportsDeveloperRole: true },
        },
      },
    });
    expect(parsedValid.baseUrl).toBeUndefined();
    expect(parsedValid.models?.[0]?.input).toStrictEqual(["text", "image"]);

    const badDir = makeTempDir();
    writeFileSync(join(badDir, "models.json"), "{ invalid json");
    expect(loadModelsJsonFile(badDir)).toStrictEqual({ providers: {} });
  });
});

describe("Compatible APIs, secrets resolution & runtime loading", () => {
  it("resolves all 5 COMPATIBLE_APIS, $ENV, !cmd, keyless Ollama, authHeader & modelOverrides", async () => {
    for (const api of COMPATIBLE_APIS) {
      expect(getApiStreamsForCompatibleApi(api)).toBeDefined();
    }
    const authCtx = makeTestAuthContext();
    expect(await resolveConfigSecretValue("$CUSTOM_GATEWAY_KEY", authCtx)).toBe("env-secret-42");
    expect(await resolveConfigSecretValue("literal-token", authCtx)).toBe("literal-token");
    expect(await resolveConfigSecretValue("!printf cmd-token-99", authCtx)).toBe("cmd-token-99");
    expect(await resolveConfigSecretValue("   ", authCtx)).toBeUndefined();

    const dir = makeTempDir();
    writeSampleModelsFile(dir);
    const loaded = loadModelsJsonFile(dir);
    expect(Object.keys(loaded.providers)).toStrictEqual(["ollama", "proxy", "openai"]);

    const ollamaResolved = await buildStandaloneCustomProvider(
      "ollama",
      loaded.providers["ollama"]!,
    ).auth.apiKey?.resolve({ ctx: authCtx, signal: new AbortController().signal });
    expect(ollamaResolved?.auth).toMatchObject({
      apiKey: "local",
      baseUrl: "http://localhost:11434/v1",
    });

    const proxyResolved = await buildStandaloneCustomProvider(
      "proxy",
      loaded.providers["proxy"]!,
    ).auth.apiKey?.resolve({ ctx: authCtx, signal: new AbortController().signal });
    expect(proxyResolved?.auth.headers).toMatchObject({
      Authorization: "Bearer env-secret-42",
      "X-Env": "env-secret-42",
      "X-Static": "yes",
      "X-Drop": null,
    });

    const runtime = createAiRuntime({ dataDir: dir, env: { CUSTOM_GATEWAY_KEY: "env-secret-42" } });
    try {
      expect(runtime.models.getProvider("openai")?.baseUrl).toBe("https://gateway.example.com/v1");
      const models = await runtime.listModels({ configuredOnly: true });
      const keys = models.map((m) => `${m.provider}:${m.id}`);
      expect(keys).toContain("ollama:qwen3:8b");
      expect(keys).toContain("proxy:claude-proxy");
    } finally {
      runtime.close();
    }
  });
});

describe("FileCredentialStore file-locked refresh", () => {
  it("writes auth.json with 0o600 perms and serializes concurrent OAuth refreshes via lockfile", async () => {
    const dir = makeTempDir();
    const store = FileCredentialStore.forDataDir(dir);
    const expiredCred: OAuthCredential = {
      type: "oauth",
      access: "old-access",
      refresh: "refresh-1",
      expires: 1000,
    };

    await store.modify("xai", () => Promise.resolve(expiredCred));
    expect(statSync(store.filePath).mode & 0o777).toBe(0o600);
    expect(await store.list()).toStrictEqual([{ providerId: "xai", type: "oauth" }]);

    let refreshCount = 0;
    const nextSeq = () => {
      refreshCount += 1;
      return refreshCount;
    };
    const [r1, r2, r3] = await Promise.all([
      createSerializedRefreshTask(store, nextSeq),
      createSerializedRefreshTask(store, nextSeq),
      createSerializedRefreshTask(store, nextSeq),
    ]);
    expect(refreshCount).toBe(1);
    expect(r1).toMatchObject({ type: "oauth", access: "fresh-access-1", expires: 99_999 });
    expect(r2).toMatchObject({ type: "oauth", access: "fresh-access-1", expires: 99_999 });
    expect(r3).toMatchObject({ type: "oauth", access: "fresh-access-1", expires: 99_999 });

    await store.delete("xai");
    expect(await store.read("xai")).toBeUndefined();
    const ac = new AbortController();
    ac.abort();
    expect(() => store.read("xai", { signal: ac.signal })).toThrow(/aborted/u);
  });
});

describe("AI defaults & deviceId persistence", () => {
  it("persists AI defaults and stable installation deviceId", () => {
    const dir = makeTempDir();
    expect(loadAiDefaults(dir)).toStrictEqual({
      providerId: null,
      modelId: null,
      thinkingLevel: "medium",
    });
    const saved = saveAiDefaults(dir, {
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
      thinkingLevel: "high",
    });
    expect(loadAiDefaults(dir)).toStrictEqual(saved);
    const id1 = getOrCreateInstallationDeviceId(dir);
    expect(getOrCreateInstallationDeviceId(dir)).toBe(id1);
  });
});
