import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { X_API_BASE_URL } from "@x-guru/core/xapi";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { resolveSafeXApiBaseUrl } from "./context.js";

describe("@x-guru/server app", () => {
  it("returns 200 OK JSON on GET /health", async () => {
    const app = createApp();
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({
      status: "ok",
      app: APP_NAME,
      version: APP_VERSION,
    });
  });

  it("returns 404 for unknown routes", async () => {
    const app = createApp();
    const response = await app.request("/does-not-exist");
    expect(response.status).toBe(404);
  });

  it("restricts X API base URL overrides to api.x.com or loopback hosts", () => {
    expect(resolveSafeXApiBaseUrl(undefined, {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("https://api.x.com/2/", {})).toBe("https://api.x.com/2");
    expect(resolveSafeXApiBaseUrl("http://127.0.0.1:4555/2/", {})).toBe("http://127.0.0.1:4555/2");
    expect(
      resolveSafeXApiBaseUrl(undefined, { XGURU_X_API_BASE_URL: "http://localhost:9999/2" }),
    ).toBe("http://localhost:9999/2");
    expect(resolveSafeXApiBaseUrl("https://evil.example/2", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("not-a-valid-url", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("https://user:pass@api.x.com/2", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("http://user@127.0.0.1:4555/2", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("https://api.x.com/2?foo=1", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("http://127.0.0.1:4555/2#frag", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("https://api.x.com:8443/2", {})).toBe(X_API_BASE_URL);

    vi.stubEnv("XGURU_X_API_BASE_URL", "http://127.0.0.1:7777/2");
    try {
      expect(resolveSafeXApiBaseUrl(undefined, {})).toBe(X_API_BASE_URL);
      expect(resolveSafeXApiBaseUrl()).toBe("http://127.0.0.1:7777/2");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
