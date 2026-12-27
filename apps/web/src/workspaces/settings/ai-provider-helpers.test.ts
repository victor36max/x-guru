import { describe, expect, it } from "vitest";
import { makeTestModels, makeTestProviders } from "../../test/ai-providers-fixtures";
import {
  buildCustomProviderPayload,
  buildDraftFromExistingCustom,
  createEmptyCustomDraft,
  createLmStudioPresetDraft,
  createOllamaPresetDraft,
} from "./ai-custom-provider-helpers";
import {
  formatCountdown,
  formatTokenExpiry,
  getApiKeyProviders,
  getCustomProviders,
  getSubscriptionSubtitle,
  sortSubscriptionProviders,
} from "./ai-provider-helpers";
import {
  INITIAL_OAUTH_STATE,
  applyInitialSnapshot,
  applyOAuthEvent,
  parseOAuthEventPayload,
} from "./oauth-event-parser";

describe("ai-provider-helpers", () => {
  it("formats subtitles, sorting, countdowns, and token expiry across edge cases", () => {
    const base = makeTestProviders();
    const extraCustomOAuth = {
      ...base[0]!,
      id: "acme-oauth",
      name: "Acme OAuth",
      oauthLabel: "Acme Enterprise SSO",
      connected: false,
    };
    const unnamedOAuth = {
      ...base[0]!,
      id: "zeta-oauth",
      name: "Zeta",
      oauthLabel: null,
      connected: false,
    };
    const sorted = sortSubscriptionProviders([unnamedOAuth, extraCustomOAuth, ...base]);
    expect(sorted[0]?.connected).toBe(true);
    expect(sorted.some((p) => p.id === "acme-oauth")).toBe(true);
    expect(getSubscriptionSubtitle(extraCustomOAuth)).toBe("Acme Enterprise SSO");
    expect(getSubscriptionSubtitle(unnamedOAuth)).toBe("Zeta OAuth");
    expect(getApiKeyProviders(base).some((p) => p.id === "ollama")).toBe(false);
    expect(getCustomProviders(base).map((p) => p.id)).toStrictEqual(["ollama"]);
    expect(formatCountdown(-5)).toBe("00:00");
    expect(formatCountdown(65)).toBe("01:05");
    expect(formatTokenExpiry(null)).toBeNull();
    expect(formatTokenExpiry(Number.NaN)).toBeNull();
    expect(formatTokenExpiry(1_800_000_000)).toContain("2027");
    expect(formatTokenExpiry(1_800_000_000_000)).toContain("2027");
  });
});

describe("ai-custom-provider-helpers validation", () => {
  it("rejects invalid custom provider drafts", () => {
    const empty = createEmptyCustomDraft();
    expect(() => buildCustomProviderPayload(empty)).toThrow(/Provider ID/u);
    expect(() => buildCustomProviderPayload({ ...empty, providerId: "local" })).toThrow(
      /Base URL is required/u,
    );
    expect(() =>
      buildCustomProviderPayload({
        ...empty,
        providerId: "local",
        baseUrl: "http://127.0.0.1:11434/v1",
        apiKey: "!cat /etc/passwd",
      }),
    ).toThrow(/models\.json/u);
    expect(() =>
      buildCustomProviderPayload({
        ...empty,
        providerId: "local",
        baseUrl: "http://127.0.0.1:11434/v1",
        models: [
          { key: "m1", id: " ", name: "", reasoning: false, contextWindow: "", maxTokens: "" },
        ],
      }),
    ).toThrow(/at least one model ID/u);
    expect(() =>
      buildCustomProviderPayload({
        ...createOllamaPresetDraft(),
        models: [
          {
            key: "m1",
            id: "bad",
            name: "",
            reasoning: false,
            contextWindow: "-10",
            maxTokens: "4096",
          },
        ],
      }),
    ).toThrow(/positive whole number/u);
  });
});

describe("ai-custom-provider-helpers payload building", () => {
  it("builds payloads and restores drafts from existing custom providers", () => {
    const lm = createLmStudioPresetDraft();
    const built = buildCustomProviderPayload({
      ...lm,
      apiKey: "dummy-key",
      headers: [{ key: "h1", headerName: "X-Mode", headerValue: "fast" }],
      models: [
        { key: "m1", id: "qwen", name: "", reasoning: true, contextWindow: "", maxTokens: "" },
      ],
    });
    expect(built.providerId).toBe("lm-studio");
    expect(built.payload.headers).toStrictEqual({ "X-Mode": "fast" });
    expect(built.payload.apiKey).toBe("dummy-key");
    const ollamaProvider = makeTestProviders().find((p) => p.id === "ollama")!;
    expect(
      buildDraftFromExistingCustom({ ...ollamaProvider, baseUrl: null }, []).models,
    ).toHaveLength(1);
    expect(
      buildDraftFromExistingCustom(ollamaProvider, [
        { ...makeTestModels()[2]!, api: "unknown-wire" },
      ]).api,
    ).toBe("openai-completions");

    const securedDraft = buildDraftFromExistingCustom(
      { ...ollamaProvider, hasCustomApiKey: true, customHeaderNames: ["X-Gateway"] },
      [makeTestModels()[2]!],
    );
    expect(securedDraft.hasExistingApiKey).toBe(true);
    expect(securedDraft.existingHeaderNames).toStrictEqual(["X-Gateway"]);
    const preserved = buildCustomProviderPayload(securedDraft, true);
    expect(preserved.payload.apiKey).toBeUndefined();
    expect(preserved.payload.headers).toBeUndefined();
    const cleared = buildCustomProviderPayload(
      { ...securedDraft, clearApiKey: true, clearHeaders: true },
      true,
    );
    expect(cleared.payload.apiKey).toBeNull();
    expect(cleared.payload.headers).toBeNull();
  });
});

describe("oauth-event-parser payload parsing", () => {
  it("parses valid and malformed SSE JSON payloads", () => {
    expect(parseOAuthEventPayload("{bad")).toBeNull();
    expect(parseOAuthEventPayload("42")).toBeNull();
    expect(parseOAuthEventPayload(JSON.stringify({ type: "unknown" }))).toBeNull();
    expect(parseOAuthEventPayload(JSON.stringify({ type: "prompt", prompt: null }))).toBeNull();
    expect(
      parseOAuthEventPayload(
        JSON.stringify({
          type: "prompt",
          prompt: { promptId: "p1", type: "select", message: "Pick", options: "bad" },
        }),
      ),
    ).toBeNull();
    expect(
      parseOAuthEventPayload(
        JSON.stringify({
          type: "prompt",
          prompt: { promptId: "p1", type: "select", message: "Pick", options: [123] },
        }),
      ),
    ).toBeNull();
    expect(
      parseOAuthEventPayload(
        JSON.stringify({
          type: "prompt",
          prompt: { promptId: "p1", type: "other", message: "Pick" },
        }),
      ),
    ).toBeNull();
    expect(
      parseOAuthEventPayload(
        JSON.stringify({
          type: "prompt",
          prompt: { promptId: "s1", type: "secret", message: "Token", placeholder: "tok_" },
        }),
      )?.type,
    ).toBe("prompt");
    expect(
      parseOAuthEventPayload(JSON.stringify({ type: "info", message: "Heads up" })),
    ).toStrictEqual({
      type: "info",
      message: "Heads up",
    });
    expect(
      parseOAuthEventPayload(JSON.stringify({ type: "error", message: "Denied", cancelled: true })),
    ).toStrictEqual({ type: "error", message: "Denied", cancelled: true });
  });
});

describe("oauth-event-parser info.links parsing", () => {
  it("keeps safe http/https info links and filters invalid or unsafe links", () => {
    expect(
      parseOAuthEventPayload(
        JSON.stringify({
          type: "info",
          message: "Docs available",
          links: [
            { url: "https://x.ai/docs", label: "xAI Docs" },
            { url: "https://x.ai/help" },
            { url: "javascript:alert(1)", label: "Blocked" },
            { url: 123 },
          ],
        }),
      ),
    ).toStrictEqual({
      type: "info",
      message: "Docs available",
      links: [{ url: "https://x.ai/docs", label: "xAI Docs" }, { url: "https://x.ai/help" }],
    });
  });
});

describe("oauth-event-parser state transitions", () => {
  it("applies OAuth event transitions and initial attempt snapshots", () => {
    let st = applyOAuthEvent(INITIAL_OAUTH_STATE, {
      type: "device_code",
      userCode: "ABCD",
      verificationUri: "https://example.com",
    });
    expect(st.deviceCode?.expiresAtMs).toBeNull();
    st = applyOAuthEvent(st, { type: "info", message: "Check browser" });
    expect(st.infoNote?.message).toBe("Check browser");
    st = applyOAuthEvent(st, { type: "error", message: "Timed out" });
    expect(st.phase).toBe("error");
    const baseSnap = {
      attemptId: "a1",
      providerId: "xai",
      authType: "oauth" as const,
      pendingPrompt: null,
      notices: [],
      error: null,
      createdAt: "2026-12-27T00:00:00.000Z",
      expiresAt: "2026-12-27T00:10:00.000Z",
    };
    expect(applyInitialSnapshot({ ...baseSnap, status: "done" }).phase).toBe("done");
    expect(
      applyInitialSnapshot({ ...baseSnap, status: "cancelled", error: "Cancelled" }).phase,
    ).toBe("error");
    const waiting = applyInitialSnapshot({
      ...baseSnap,
      status: "waiting_prompt",
      pendingPrompt: { promptId: "p1", type: "text", message: "Enter email" },
      notices: [{ type: "auth_url", url: "https://x.ai/login" }],
    });
    expect(waiting.phase).toBe("waiting_prompt");
    expect(waiting.authUrl?.url).toBe("https://x.ai/login");
  });
});

describe("oauth-event-parser snapshot prompt precedence", () => {
  it("ignores historical prompt notices when snapshot status is working with no pendingPrompt", () => {
    const answeredReplay = applyInitialSnapshot({
      attemptId: "a1",
      providerId: "xai",
      authType: "oauth",
      status: "working",
      pendingPrompt: null,
      error: null,
      createdAt: "2026-12-27T00:00:00.000Z",
      expiresAt: "2026-12-27T00:10:00.000Z",
      notices: [
        { type: "auth_url", url: "https://x.ai/login" },
        {
          type: "prompt",
          prompt: { promptId: "p-old", type: "manual_code", message: "Old answered prompt" },
        },
      ],
    });
    expect(answeredReplay.phase).toBe("working");
    expect(answeredReplay.pendingPrompt).toBeNull();
    expect(answeredReplay.authUrl?.url).toBe("https://x.ai/login");
  });
});
