import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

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
});
