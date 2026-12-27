import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { COMPATIBLE_APIS, loadModelsJsonFile } from "../ai/index.js";
import { jsonReq } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createAiTestServer(options?: {
  readonly piAgentDir?: string;
  readonly useMemoryStore?: boolean;
}) {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-ai-"));
  const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
  const memoryStore = options?.useMemoryStore === true ? new InMemoryCredentialStore() : undefined;
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    now: () => new Date("2026-12-27T10:00:00.000Z"),
    ssePollIntervalMs: 0,
    credentialStore: memoryStore,
    piAgentDir: options?.piAgentDir,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { ...runtime, dir, memoryStore };
}

function seedPiDir(): string {
  const piDir = mkdtempSync(join(tmpdir(), "xguru-pi-route-"));
  cleanups.push(() => {
    rmSync(piDir, { recursive: true, force: true });
  });
  writeFileSync(
    join(piDir, "auth.json"),
    JSON.stringify({ xai: { type: "api_key", key: "xai-top-secret-key" } }),
  );
  writeFileSync(
    join(piDir, "models.json"),
    JSON.stringify({
      providers: {
        localgw: {
          name: "Local Gateway",
          baseUrl: "http://127.0.0.1:8080/v1",
          api: "openai-responses",
          models: [{ id: "gw-1" }],
        },
      },
    }),
  );
  return piDir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("AI Providers listing & API key CRUD (/api/ai/providers)", () => {
  it("lists built-in OAuth + API-key providers and sets/deletes API keys without leaking secrets", async () => {
    const rt = createAiTestServer({ useMemoryStore: true });
    const listText = await (await rt.app.request("/api/ai/providers")).text();
    for (const id of [
      "xai",
      "anthropic",
      "openai",
      "openai-codex",
      "github-copilot",
      "openrouter",
      "kimi-coding",
      "meta",
      "radius",
    ]) {
      expect(listText).toContain(`"id":"${id}"`);
    }

    const setKeyRes = await rt.app.request(
      jsonReq("/api/ai/providers/anthropic/api-key", "POST", {
        apiKey: "sk-ant-secret-token-xyz",
        env: { ACCOUNT_ID: "acc-1" },
      }),
    );
    expect(setKeyRes.status).toBe(200);
    const setKeyText = await setKeyRes.text();
    expect(setKeyText).not.toContain("sk-ant-secret-token-xyz");
    expect(JSON.parse(setKeyText)).toMatchObject({
      provider: { id: "anthropic", connected: true, authKind: "api_key" },
    });
    expect(await rt.memoryStore?.read("anthropic")).toMatchObject({
      type: "api_key",
      key: "sk-ant-secret-token-xyz",
    });

    expect(
      (await rt.app.request("/api/ai/providers/anthropic/credential", { method: "DELETE" })).status,
    ).toBe(200);
    expect(await rt.memoryStore?.read("anthropic")).toBeUndefined();
  });
});

describe("Custom providers CRUD (all 5 wire APIs) & AI defaults", () => {
  it("creates custom providers across all 5 COMPATIBLE_APIS, lists models, and updates defaults", async () => {
    const rt = createAiTestServer({ useMemoryStore: true });
    const putResults = await Promise.all(
      COMPATIBLE_APIS.map((api) =>
        Promise.resolve(
          rt.app.request(
            jsonReq(`/api/ai/providers/custom/custom-${api}`, "PUT", {
              name: `Custom ${api}`,
              baseUrl: "http://127.0.0.1:11434/v1",
              api,
              models: [{ id: `model-${api}`, reasoning: true, input: ["text"] }],
            }),
          ),
        ),
      ),
    );
    expect(putResults.every((res) => res.status === 200)).toBe(true);
    const modelsText = await (await rt.app.request("/api/ai/models")).text();
    for (const api of COMPATIBLE_APIS) {
      expect(modelsText).toContain(`"id":"model-${api}"`);
    }
    expect(
      (await rt.app.request("/api/ai/models?configuredOnly=false&providerId=openai")).status,
    ).toBe(200);
    const defaultsBody = {
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
      thinkingLevel: "high",
    };
    await expect(
      (await rt.app.request(jsonReq("/api/ai/defaults", "PATCH", defaultsBody))).json(),
    ).resolves.toMatchObject({ defaults: defaultsBody });
    expect(
      (await rt.app.request(jsonReq("/api/ai/defaults", "PATCH", { thinkingLevel: "bogus" })))
        .status,
    ).toBe(400);
    expect(
      (
        await rt.app.request("/api/ai/providers/custom/custom-openai-completions", {
          method: "DELETE",
        })
      ).status,
    ).toBe(200);
  });
});

function seedSecuredCustomProvider(rt: ReturnType<typeof createAiTestServer>) {
  return rt.app.request(
    jsonReq("/api/ai/providers/custom/private-gw", "PUT", {
      name: "Private Gateway",
      baseUrl: "http://127.0.0.1:9000/v1",
      api: "openai-completions",
      apiKey: "sk-private-gw-secret",
      authHeader: true,
      headers: { "X-Gateway-Mode": "strict", "X-Secret-Header": "hdr-secret-99" },
      models: [{ id: "gw-model-1", name: "GW 1" }],
      modelOverrides: { "gpt-4o": { reasoning: true } },
    }),
  );
}

describe("Custom provider edit credential & header preservation", () => {
  it("preserves existing apiKey, headers, authHeader, and modelOverrides on edit unless cleared", async () => {
    const rt = createAiTestServer({ useMemoryStore: true });
    const createRes = await seedSecuredCustomProvider(rt);
    expect(createRes.status).toBe(200);
    const createText = await createRes.text();
    expect(createText).not.toContain("sk-private-gw-secret");
    expect(createText).not.toContain("hdr-secret-99");
    expect(JSON.parse(createText)).toMatchObject({
      provider: {
        id: "private-gw",
        hasCustomApiKey: true,
        customHeaderNames: ["X-Gateway-Mode", "X-Secret-Header"],
      },
    });
    const editRes = await rt.app.request(
      jsonReq("/api/ai/providers/custom/private-gw", "PUT", {
        name: "Private Gateway v2",
        baseUrl: "http://127.0.0.1:9000/v1",
        api: "openai-completions",
        models: [
          { id: "gw-model-1", name: "GW 1" },
          { id: "gw-model-2", name: "GW 2", reasoning: true },
        ],
      }),
    );
    expect(editRes.status).toBe(200);
    expect(loadModelsJsonFile(rt.dir).providers["private-gw"]).toMatchObject({
      apiKey: "sk-private-gw-secret",
      authHeader: true,
      headers: { "X-Gateway-Mode": "strict", "X-Secret-Header": "hdr-secret-99" },
      modelOverrides: { "gpt-4o": { reasoning: true } },
    });
    const clearRes = await rt.app.request(
      jsonReq("/api/ai/providers/custom/private-gw", "PUT", {
        name: "Private Gateway v2",
        baseUrl: "http://127.0.0.1:9000/v1",
        api: "openai-completions",
        apiKey: null,
        headers: null,
        models: [{ id: "gw-model-1", name: "GW 1" }],
      }),
    );
    expect(await clearRes.json()).toMatchObject({
      provider: { id: "private-gw", hasCustomApiKey: false, customHeaderNames: [] },
    });
  });
});

describe("Explicit Pi import routes & provider validation errors", () => {
  it("previews and imports Pi auth/models over HTTP without leaking secrets", async () => {
    const rt = createAiTestServer({ piAgentDir: seedPiDir() });
    const prevText = await (await rt.app.request("/api/ai/import-pi/preview")).text();
    expect(prevText).not.toContain("xai-top-secret-key");
    expect(JSON.parse(prevText)).toMatchObject({ available: true });

    expect(
      await (
        await rt.app.request(jsonReq("/api/ai/import-pi", "POST", { overwrite: false }))
      ).json(),
    ).toStrictEqual({
      importedCredentials: ["xai"],
      skippedCredentials: [],
      importedCustomProviders: ["localgw"],
      skippedCustomProviders: [],
    });
    expect(
      await (
        await rt.app.request(
          jsonReq("/api/ai/import-pi", "POST", { overwrite: true, providerIds: ["xai"] }),
        )
      ).json(),
    ).toStrictEqual({
      importedCredentials: ["xai"],
      skippedCredentials: [],
      importedCustomProviders: [],
      skippedCustomProviders: [],
    });
    expect(
      (
        await rt.app.request(
          jsonReq("/api/ai/providers/anthropic/api-key", "POST", { apiKey: "sk-1", env: "bad" }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await rt.app.request(
          jsonReq("/api/ai/providers/unknown/api-key", "POST", { apiKey: "sk-1" }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await rt.app.request("/api/ai/providers/custom/nonexistent", { method: "DELETE" })).status,
    ).toBe(400);
  });
});

describe("Custom provider !cmd rejection over HTTP", () => {
  it("rejects !-prefixed shell command apiKey on PUT /api/ai/providers/custom/:id with 400", async () => {
    const rt = createAiTestServer({ useMemoryStore: true });
    const cmdRes = await rt.app.request(
      jsonReq("/api/ai/providers/custom/cmd-rejected", "PUT", {
        baseUrl: "http://127.0.0.1:11434/v1",
        api: "openai-completions",
        apiKey: "!echo pwned",
        models: [{ id: "m1" }],
      }),
    );
    expect(cmdRes.status).toBe(400);
    expect(await cmdRes.text()).toContain("models.json");
    expect(await (await rt.app.request("/api/ai/providers")).text()).not.toContain("cmd-rejected");
  });
});
