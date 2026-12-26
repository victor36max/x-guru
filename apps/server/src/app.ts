import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { Hono } from "hono";

export function createApp() {
  const app = new Hono();

  app.get("/health", (c) => {
    return c.json(
      {
        status: "ok",
        app: APP_NAME,
        version: APP_VERSION,
      },
      200,
    );
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
