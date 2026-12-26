import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { X_API_BASE_URL } from "@x-guru/core/xapi";
import { describe, expect, it } from "vitest";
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
    expect(resolveSafeXApiBaseUrl("http://127.0.0.1:4555/2/", {})).toBe("http://127.0.0.1:4555/2");
    expect(
      resolveSafeXApiBaseUrl(undefined, { XGURU_X_API_BASE_URL: "http://localhost:9999/2" }),
    ).toBe("http://localhost:9999/2");
    expect(resolveSafeXApiBaseUrl("https://evil.example/2", {})).toBe(X_API_BASE_URL);
    expect(resolveSafeXApiBaseUrl("not-a-valid-url", {})).toBe(X_API_BASE_URL);
  });
});
