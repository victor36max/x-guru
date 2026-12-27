import {
  type AssistantMessageEventStream,
  type AuthContext,
  type ImageModel,
  type Model,
  type Provider,
  createAssistantMessageEventStream,
  normalizeContext,
} from "@earendil-works/pi-ai";
import { describe, expect, it, vi } from "vitest";
import { wrapBuiltinProviderWithConfig } from "./index.js";

const NATIVE_MODEL: Model<"anthropic-messages"> = {
  id: "claude-native",
  name: "Claude Native",
  api: "anthropic-messages",
  provider: "anthropic",
  baseUrl: "https://api.anthropic.com",
  reasoning: true,
  input: ["text"],
  cost: { input: 3, output: 15, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 200_000,
  maxTokens: 8192,
};

const SYNTHETIC_IMAGE_MODEL: ImageModel<"openrouter-images"> = {
  type: "image",
  id: "synthetic-image-model",
  name: "Synthetic Image",
  api: "openrouter-images",
  provider: "anthropic",
  baseUrl: "https://api.anthropic.com",
  input: ["text"],
  output: ["image"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

function makeAuthContext(): AuthContext {
  return {
    env: (name) => Promise.resolve(name === "CUSTOM_GATEWAY_KEY" ? "env-secret-42" : undefined),
    fileExists: () => Promise.resolve(false),
  };
}

function makeRecordingFetch(seenUrls: string[]) {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    seenUrls.push(url);
    return Promise.resolve(new Response("upstream error", { status: 500 }));
  });
}

function createSyntheticBuiltinProvider(resolveBuiltinKey = true) {
  const builtinStreamSpy = vi.fn<() => AssistantMessageEventStream>(() =>
    createAssistantMessageEventStream(),
  );
  const builtinStreamSimpleSpy = vi.fn<() => AssistantMessageEventStream>(() =>
    createAssistantMessageEventStream(),
  );
  const builtin: Provider = {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    chatApis: ["anthropic-messages"],
    auth: {
      apiKey: {
        name: "Anthropic API key",
        check: () =>
          Promise.resolve(
            resolveBuiltinKey ? { type: "api_key", source: "ANTHROPIC_API_KEY" } : undefined,
          ),
        resolve: () =>
          Promise.resolve(
            resolveBuiltinKey
              ? {
                  auth: { apiKey: "builtin-secret-key", headers: { "X-Builtin": "1" } },
                  source: "ANTHROPIC_API_KEY",
                }
              : undefined,
          ),
      },
    },
    getModels: () => [NATIVE_MODEL],
    getAllModels: () => [NATIVE_MODEL, SYNTHETIC_IMAGE_MODEL],
    stream: (model) => {
      if (model.api !== "anthropic-messages") {
        throw new Error(`Builtin does not support ${model.api}`);
      }
      return builtinStreamSpy();
    },
    streamSimple: (model) => {
      if (model.api !== "anthropic-messages") {
        throw new Error(`Builtin does not support ${model.api}`);
      }
      return builtinStreamSimpleSpy();
    },
  };
  return { builtin, builtinStreamSpy, builtinStreamSimpleSpy };
}

describe("Built-in provider override model catalog & stream routing", () => {
  it("exposes overridden/added models in getModels and getAllModels and routes compatible APIs", async () => {
    const { builtin, builtinStreamSpy, builtinStreamSimpleSpy } = createSyntheticBuiltinProvider();
    const wrapped = wrapBuiltinProviderWithConfig(builtin, {
      baseUrl: "https://proxy.example.com/v1",
      modelOverrides: {
        "claude-native": { name: "Claude via OpenAI", api: "openai-completions", maxTokens: 4096 },
      },
      models: [{ id: "extra-responses", api: "openai-responses" }],
    });

    const overridden = wrapped.getModels().find((m) => m.id === "claude-native")!;
    expect(overridden).toMatchObject({
      name: "Claude via OpenAI",
      api: "openai-completions",
      baseUrl: "https://proxy.example.com/v1",
      maxTokens: 4096,
    });
    expect(wrapped.chatApis).toEqual(
      expect.arrayContaining(["anthropic-messages", "openai-completions", "openai-responses"]),
    );

    const allModels = wrapped.getAllModels!();
    expect(allModels.map((m) => m.id)).toEqual(
      expect.arrayContaining(["claude-native", "extra-responses", "synthetic-image-model"]),
    );
    expect(allModels.find((m) => m.id === "claude-native")?.api).toBe("openai-completions");

    const seenUrls: string[] = [];
    const mockFetch = makeRecordingFetch(seenUrls);
    const transcript = normalizeContext({
      messages: [{ role: "user", content: "hi", timestamp: 1 }],
    });

    await wrapped.stream(overridden, transcript, { apiKey: "k-1", fetch: mockFetch }).result();
    await wrapped
      .streamSimple(overridden, transcript, { apiKey: "k-1", fetch: mockFetch })
      .result();
    expect(seenUrls.length).toBeGreaterThanOrEqual(2);
    expect(seenUrls.every((url) => url.includes("/chat/completions"))).toBe(true);
    expect(builtinStreamSpy).not.toHaveBeenCalled();
    expect(builtinStreamSimpleSpy).not.toHaveBeenCalled();

    wrapped.stream(NATIVE_MODEL, transcript);
    wrapped.streamSimple(NATIVE_MODEL, transcript);
    expect(builtinStreamSpy).toHaveBeenCalledTimes(1);
    expect(builtinStreamSimpleSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Built-in provider override authHeader handling", () => {
  it("applies authHeader: true on both builtinAuth resolution and customAuth fallback", async () => {
    const authCtx = makeAuthContext();
    const signal = new AbortController().signal;

    const { builtin: withKey } = createSyntheticBuiltinProvider(true);
    const wrappedBuiltinAuth = wrapBuiltinProviderWithConfig(withKey, { authHeader: true });
    const resolvedBuiltin = await wrappedBuiltinAuth.auth.apiKey?.resolve({ ctx: authCtx, signal });
    expect(resolvedBuiltin?.auth.headers).toMatchObject({
      "X-Builtin": "1",
      Authorization: "Bearer builtin-secret-key",
    });

    const { builtin: withoutKey } = createSyntheticBuiltinProvider(false);
    const wrappedFallback = wrapBuiltinProviderWithConfig(withoutKey, {
      apiKey: "$CUSTOM_GATEWAY_KEY",
      authHeader: true,
    });
    const resolvedFallback = await wrappedFallback.auth.apiKey?.resolve({ ctx: authCtx, signal });
    expect(resolvedFallback?.auth.headers).toMatchObject({
      Authorization: "Bearer env-secret-42",
    });
  });
});

describe("Built-in provider override config.apiKey precedence", () => {
  it("prefers explicit config.apiKey over ambient builtinAuth and preserves baseUrl fallback", async () => {
    const authCtx = makeAuthContext();
    const signal = new AbortController().signal;
    const { builtin } = createSyntheticBuiltinProvider(true);

    const wrappedProxy = wrapBuiltinProviderWithConfig(builtin, {
      baseUrl: "https://proxy.example.com/v1",
      apiKey: "$CUSTOM_GATEWAY_KEY",
      authHeader: true,
    });
    expect(await wrappedProxy.auth.apiKey?.check?.({ ctx: authCtx, signal })).toStrictEqual({
      type: "api_key",
      source: "CUSTOM_GATEWAY_KEY",
    });
    expect(await wrappedProxy.auth.apiKey?.resolve({ ctx: authCtx, signal })).toMatchObject({
      source: "CUSTOM_GATEWAY_KEY",
      auth: {
        apiKey: "env-secret-42",
        baseUrl: "https://proxy.example.com/v1",
        headers: { Authorization: "Bearer env-secret-42" },
      },
    });

    const wrappedKeyOnly = wrapBuiltinProviderWithConfig(builtin, {
      apiKey: "$CUSTOM_GATEWAY_KEY",
    });
    expect(await wrappedKeyOnly.auth.apiKey?.resolve({ ctx: authCtx, signal })).toMatchObject({
      source: "CUSTOM_GATEWAY_KEY",
      auth: { apiKey: "env-secret-42", baseUrl: "https://api.anthropic.com" },
    });
  });
});

describe("Built-in provider override stored key & missing env fail-closed", () => {
  it("keeps stored auth.json priority and fails closed on unset explicit $ENV key", async () => {
    const authCtx = makeAuthContext();
    const signal = new AbortController().signal;
    const { builtin } = createSyntheticBuiltinProvider(true);

    const wrappedProxy = wrapBuiltinProviderWithConfig(builtin, {
      baseUrl: "https://proxy.example.com/v1",
      apiKey: "$CUSTOM_GATEWAY_KEY",
    });
    expect(
      await wrappedProxy.auth.apiKey?.resolve({
        ctx: authCtx,
        signal,
        credential: { type: "api_key", key: "stored-override-key" },
      }),
    ).toMatchObject({
      source: "Stored API key",
      auth: { apiKey: "stored-override-key", baseUrl: "https://proxy.example.com/v1" },
    });

    const wrappedMissingEnv = wrapBuiltinProviderWithConfig(builtin, {
      baseUrl: "https://proxy.example.com/v1",
      apiKey: "$UNSET_PROXY_KEY",
    });
    expect(await wrappedMissingEnv.auth.apiKey?.check?.({ ctx: authCtx, signal })).toBeUndefined();
    expect(await wrappedMissingEnv.auth.apiKey?.resolve({ ctx: authCtx, signal })).toBeUndefined();
  });
});
