import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { Hono } from "hono";

export function createApp() {
  return new Hono().get("/health", (c) => {
    return c.json(
      {
        status: "ok" as const,
        app: APP_NAME,
        version: APP_VERSION,
      },
      200,
    );
  });
}

export type AppType = ReturnType<typeof createApp>;
