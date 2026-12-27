import { vi } from "vitest";
import {
  type AiDefaultsDto,
  type ModelSummaryDto,
  type OAuthAttemptEventDto,
  type PiImportPreviewDto,
  type ProviderSummaryDto,
  THINKING_LEVEL_OPTIONS,
  type ThinkingLevel,
} from "../lib";
import {
  makeTestDefaults,
  makeTestModels,
  makeTestPiPreview,
  makeTestProviders,
} from "./ai-providers-fixtures";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";

export class MockOAuthEventSource {
  static instances: MockOAuthEventSource[] = [];
  readonly url: string;
  closed = false;
  private readonly listeners = new Map<string, Set<(ev: Event) => void>>();

  constructor(url: string) {
    this.url = url;
    MockOAuthEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (ev: Event) => void): void {
    const bucket = this.listeners.get(type) ?? new Set();
    bucket.add(listener);
    this.listeners.set(type, bucket);
  }

  removeEventListener(type: string, listener: (ev: Event) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed = true;
  }

  emitOAuth(event: OAuthAttemptEventDto): void {
    const msg = new MessageEvent(event.type, { data: JSON.stringify(event) });
    for (const fn of this.listeners.get(event.type) ?? []) {
      fn(msg);
    }
  }

  emitTransportError(): void {
    const ev = new Event("error");
    for (const fn of this.listeners.get("error") ?? []) {
      fn(ev);
    }
  }
}

export interface MockAiServerState {
  providers: ProviderSummaryDto[];
  models: ModelSummaryDto[];
  defaults: AiDefaultsDto;
  piPreview: PiImportPreviewDto;
  cancelledAttempts: string[];
  answeredPrompts: { readonly attemptId: string; readonly value: string }[];
  attemptCounter: number;
  failProvidersOnce: boolean;
  failPiImportOnce: boolean;
  modelsGate: Promise<void> | null;
  answerGate: Promise<void> | null;
}

export function parseThinkingLevel(raw: unknown, fallback: ThinkingLevel): ThinkingLevel {
  if (typeof raw !== "string") {
    return fallback;
  }
  return THINKING_LEVEL_OPTIONS.find((lvl) => lvl === raw) ?? fallback;
}

function makeAttemptPayload(attemptId: string, providerId: string, status: string) {
  return {
    attemptId,
    providerId,
    authType: "oauth",
    status,
    pendingPrompt: null,
    notices: [],
    error: status === "cancelled" ? "Cancelled" : null,
    createdAt: "2026-12-27T10:00:00.000Z",
    expiresAt: "2026-12-27T10:10:00.000Z",
  };
}

function handleCustomProviderRoute(
  state: MockAiServerState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/ai/providers/custom/") && method === "PUT") {
    const id = decodeURIComponent(url.split("/api/ai/providers/custom/")[1] ?? "");
    const created: ProviderSummaryDto = {
      id,
      name: typeof body["name"] === "string" ? body["name"] : id,
      source: "custom",
      baseUrl: typeof body["baseUrl"] === "string" ? body["baseUrl"] : null,
      supportsOAuth: false,
      supportsApiKey: true,
      oauthLabel: null,
      isSubscription: false,
      connected: true,
      authKind: "custom",
      authSource: "custom",
      expiresAt: null,
      modelCount: Array.isArray(body["models"]) ? body["models"].length : 0,
      isCustom: true,
    };
    state.providers = [...state.providers.filter((p) => p.id !== id), created];
    return jsonResponse({ provider: created });
  }
  if (url.includes("/api/ai/providers/custom/") && method === "DELETE") {
    const id = decodeURIComponent(url.split("/api/ai/providers/custom/")[1] ?? "");
    state.providers = state.providers.filter((p) => p.id !== id);
    return jsonResponse({ ok: true, providerId: id });
  }
  return null;
}

function handleProviderCredentialRoute(
  state: MockAiServerState,
  url: string,
  method: string,
): Response | null {
  if (url.includes("/api/ai/providers/") && url.endsWith("/api-key") && method === "POST") {
    const id = decodeURIComponent(url.split("/api/ai/providers/")[1]?.split("/")[0] ?? "");
    const found = state.providers.find((p) => p.id === id);
    if (found === undefined) {
      return jsonResponse({ error: "Unknown provider" }, 400);
    }
    const updated: ProviderSummaryDto = {
      ...found,
      connected: true,
      authKind: "api_key",
      authSource: "api_key",
    };
    state.providers = state.providers.map((p) => (p.id === id ? updated : p));
    return jsonResponse({ provider: updated });
  }
  if (url.includes("/api/ai/providers/") && url.endsWith("/credential") && method === "DELETE") {
    const id = decodeURIComponent(url.split("/api/ai/providers/")[1]?.split("/")[0] ?? "");
    state.providers = state.providers.map((p) =>
      p.id === id
        ? { ...p, connected: false, authKind: null, authSource: null, expiresAt: null }
        : p,
    );
    return jsonResponse({ ok: true, providerId: id });
  }
  return null;
}

function handleOAuthRoute(
  state: MockAiServerState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/ai/auth/start") && method === "POST") {
    state.attemptCounter += 1;
    const id = `att-${String(state.attemptCounter)}`;
    const pid = typeof body["providerId"] === "string" ? body["providerId"] : "xai";
    return jsonResponse({ attempt: makeAttemptPayload(id, pid, "working") }, 201);
  }
  if (url.includes("/api/ai/auth/answer/") && method === "POST") {
    const id = decodeURIComponent(url.split("/api/ai/auth/answer/")[1] ?? "");
    state.answeredPrompts.push({
      attemptId: id,
      value: typeof body["value"] === "string" ? body["value"] : "",
    });
    return jsonResponse({ attempt: makeAttemptPayload(id, "anthropic", "working") });
  }
  if (url.includes("/api/ai/auth/cancel/") && method === "POST") {
    const id = decodeURIComponent(url.split("/api/ai/auth/cancel/")[1] ?? "");
    state.cancelledAttempts.push(id);
    return jsonResponse({ attempt: makeAttemptPayload(id, "xai", "cancelled") });
  }
  return null;
}

function handleAiReadOrImportRoute(
  state: MockAiServerState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/ai/providers") && method === "GET") {
    if (state.failProvidersOnce) {
      state.failProvidersOnce = false;
      return jsonResponse({ error: "AI runtime unavailable" }, 500);
    }
    return jsonResponse({ providers: state.providers, defaults: state.defaults });
  }
  if (url.includes("/api/ai/models")) {
    const pid = new URL(url, "http://localhost").searchParams.get("providerId");
    const filtered = pid === null ? state.models : state.models.filter((m) => m.provider === pid);
    return jsonResponse({ models: filtered, defaults: state.defaults });
  }
  if (url.includes("/api/ai/defaults") && method === "PATCH") {
    state.defaults = {
      providerId: typeof body["providerId"] === "string" ? body["providerId"] : null,
      modelId: typeof body["modelId"] === "string" ? body["modelId"] : null,
      thinkingLevel: parseThinkingLevel(body["thinkingLevel"], state.defaults.thinkingLevel),
    };
    return jsonResponse({ defaults: state.defaults });
  }
  if (url.includes("/api/ai/import-pi/preview")) {
    return jsonResponse(state.piPreview);
  }
  if (url.includes("/api/ai/import-pi") && method === "POST") {
    if (state.failPiImportOnce) {
      state.failPiImportOnce = false;
      return jsonResponse({ error: "Pi directory permission denied" }, 500);
    }
    return jsonResponse({
      importedCredentials: ["xai"],
      skippedCredentials: body["overwrite"] === true ? [] : ["anthropic"],
      importedCustomProviders: ["local-vllm"],
      skippedCustomProviders: [],
    });
  }
  return null;
}

export function createMockAiServer(options?: {
  readonly failProvidersOnce?: boolean;
  readonly failPiImportOnce?: boolean;
  readonly piAvailable?: boolean;
}) {
  const state: MockAiServerState = {
    providers: makeTestProviders(),
    models: makeTestModels(),
    defaults: makeTestDefaults(),
    piPreview: makeTestPiPreview({ available: options?.piAvailable ?? true }),
    cancelledAttempts: [],
    answeredPrompts: [],
    attemptCounter: 0,
    failProvidersOnce: options?.failProvidersOnce === true,
    failPiImportOnce: options?.failPiImportOnce === true,
    modelsGate: null,
    answerGate: null,
  };
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const body = parseJsonBody(init?.body);
    if (url.includes("/api/profile")) {
      return jsonResponse(makeProfileResponse());
    }
    if (url.includes("/api/xapi/status")) {
      return jsonResponse(makeXApiStatus());
    }
    if (url.includes("/api/ai/models") && state.modelsGate !== null) {
      const gate = state.modelsGate;
      state.modelsGate = null;
      await gate;
    }
    if (url.includes("/api/ai/auth/answer/") && state.answerGate !== null) {
      const gate = state.answerGate;
      state.answerGate = null;
      await gate;
    }
    const handled =
      handleCustomProviderRoute(state, url, method, body) ??
      handleProviderCredentialRoute(state, url, method) ??
      handleOAuthRoute(state, url, method, body) ??
      handleAiReadOrImportRoute(state, url, method, body);
    return handled ?? jsonResponse(makeLiveSnapshot());
  });
  return { spy, state };
}
