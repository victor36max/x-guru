import type { AuthRedirect, AuthRedirectAccepts, AuthRedirectRequest } from "@earendil-works/pi-ai";

export const OAUTH_CALLBACK_PATH = "/api/auth/oauth/callback";

export const HARDENED_CALLBACK_HEADERS: Readonly<Record<string, string>> = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
};

const SUCCESS_HTML = [
  "<!doctype html>",
  '<html lang="en"><head><meta charset="utf-8"><title>Sign-in Complete</title></head>',
  "<body><main><h1>Sign-in complete</h1>",
  "<p>You may close this window and return to X-Guru.</p>",
  "</main></body></html>",
].join("");

const ERROR_HTML = [
  "<!doctype html>",
  '<html lang="en"><head><meta charset="utf-8"><title>Sign-in Error</title></head>',
  "<body><main><h1>Sign-in could not be completed</h1>",
  "<p>Return to X-Guru to retry or cancel the sign-in attempt.</p>",
  "</main></body></html>",
].join("");

const CONFLICT_HTML = [
  "<!doctype html>",
  '<html lang="en"><head><meta charset="utf-8"><title>Sign-in Already Processed</title></head>',
  "<body><main><h1>Sign-in already processed</h1>",
  "<p>This callback link has already been used. You may close this window.</p>",
  "</main></body></html>",
].join("");

export interface OAuthCallbackResponse {
  readonly status: 200 | 400 | 409;
  readonly html: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly reason: string;
}

interface PendingCallbackEntry {
  readonly state: string;
  readonly origin: string;
  readonly path: string;
  consumed: boolean;
  readonly resolve: (redirectUrl: string) => void;
  readonly reject: (error: Error) => void;
  readonly cleanup: () => void;
}

function noopString(_url: string): void {}
function noopError(_err: Error): void {}

function makeCallbackResponse(status: 200 | 400 | 409, reason: string): OAuthCallbackResponse {
  const html = status === 200 ? SUCCESS_HTML : status === 409 ? CONFLICT_HTML : ERROR_HTML;
  return { status, html, headers: HARDENED_CALLBACK_HEADERS, reason };
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function doesCallbackAcceptUrl(accepts: AuthRedirectAccepts, callbackUrl: URL): boolean {
  const normalized = callbackUrl.toString();
  if (accepts.type === "exact") {
    return accepts.uri === normalized;
  }
  const hasExplicitPort = callbackUrl.port.length > 0;
  const isLoopback =
    callbackUrl.protocol === "http:" && isLoopbackHost(callbackUrl.hostname) && hasExplicitPort;
  if (accepts.type === "loopback") {
    if (!isLoopback) {
      return false;
    }
    return accepts.path === undefined || accepts.path === callbackUrl.pathname;
  }
  return callbackUrl.protocol === "https:" || isLoopback;
}

export function hasDuplicateQueryParams(url: URL): boolean {
  const seen = new Set<string>();
  const rawQuery = url.search.startsWith("?") ? url.search.slice(1) : url.search;
  if (rawQuery.length === 0) {
    return false;
  }
  for (const part of rawQuery.split("&")) {
    if (part.length === 0) {
      continue;
    }
    const eqIndex = part.indexOf("=");
    const rawKey = eqIndex === -1 ? part : part.slice(0, eqIndex);
    let decodedKey: string;
    try {
      decodedKey = decodeURIComponent(rawKey.replaceAll("+", " "));
    } catch {
      return true;
    }
    if (seen.has(decodedKey)) {
      return true;
    }
    seen.add(decodedKey);
  }
  return false;
}

function resolveValidatedCallbackUrl(
  request: AuthRedirectRequest,
  callbackOrigin: string,
): { readonly state: string; readonly callbackUrl: URL } | undefined {
  const state = request.state?.trim();
  if (state === undefined || state.length === 0 || request.signal.aborted) {
    return undefined;
  }
  try {
    const callbackUrl = new URL(OAUTH_CALLBACK_PATH, callbackOrigin);
    return doesCallbackAcceptUrl(request.accepts, callbackUrl) ? { state, callbackUrl } : undefined;
  } catch {
    return undefined;
  }
}

export class OAuthCallbackRegistry {
  private readonly pending = new Map<string, PendingCallbackEntry>();

  public register(request: AuthRedirectRequest, callbackOrigin: string): AuthRedirect | undefined {
    const validated = resolveValidatedCallbackUrl(request, callbackOrigin);
    if (validated === undefined || this.pending.has(validated.state)) {
      return undefined;
    }
    const { state, callbackUrl } = validated;

    let resolveWait: (url: string) => void = noopString;
    let rejectWait: (error: Error) => void = noopError;
    const waitPromise = new Promise<string>((resolve, reject) => {
      resolveWait = resolve;
      rejectWait = reject;
    });
    waitPromise.catch(() => {});

    const onAbort = () => {
      const current = this.pending.get(state);
      if (current !== undefined && !current.consumed) {
        this.pending.delete(state);
        rejectWait(new Error("OAuth callback listener aborted"));
      }
    };
    const cleanup = () => {
      request.signal.removeEventListener("abort", onAbort);
    };

    request.signal.addEventListener("abort", onAbort, { once: true });
    this.pending.set(state, {
      state,
      origin: callbackUrl.origin,
      path: callbackUrl.pathname,
      consumed: false,
      resolve: (url) => {
        cleanup();
        resolveWait(url);
      },
      reject: (error) => {
        cleanup();
        rejectWait(error);
      },
      cleanup,
    });

    return { uri: callbackUrl.toString(), wait: () => waitPromise };
  }

  public handleCallback(requestUrl: string): OAuthCallbackResponse {
    let url: URL;
    try {
      url = new URL(requestUrl);
    } catch {
      return makeCallbackResponse(400, "invalid_url");
    }
    if (hasDuplicateQueryParams(url)) {
      return makeCallbackResponse(400, "duplicate_query_params");
    }
    const state = url.searchParams.get("state")?.trim();
    if (state === undefined || state.length === 0) {
      return makeCallbackResponse(400, "missing_state");
    }
    const entry = this.pending.get(state);
    if (entry === undefined) {
      return makeCallbackResponse(400, "unknown_state");
    }
    if (url.origin !== entry.origin || url.pathname !== entry.path) {
      return makeCallbackResponse(400, "origin_or_path_mismatch");
    }
    if (entry.consumed) {
      return makeCallbackResponse(409, "already_consumed");
    }
    entry.consumed = true;
    entry.resolve(url.toString());
    return makeCallbackResponse(200, "ok");
  }

  public releaseState(state: string): void {
    const entry = this.pending.get(state);
    if (entry !== undefined) {
      entry.cleanup();
      this.pending.delete(state);
    }
  }

  public closeAll(): void {
    for (const entry of this.pending.values()) {
      entry.cleanup();
      if (!entry.consumed) {
        entry.reject(new Error("OAuth callback registry closed"));
      }
    }
    this.pending.clear();
  }
}
