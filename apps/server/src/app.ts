import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { Hono } from "hono";
import { type ServerContext, type ServerContextOptions, createServerContext } from "./context.js";
import { createApiRoutes } from "./routes/index.js";

export type {
  LiveAuditionItem,
  LiveSnapshot,
  ServerContext,
  ServerContextOptions,
} from "./context.js";
export type { ServerSseEvent, ServerSseEventType } from "./events-bus.js";

export function createAppWithContext(ctx: ServerContext) {
  return new Hono()
    .get("/health", (c) => {
      return c.json(
        {
          status: "ok" as const,
          app: APP_NAME,
          version: APP_VERSION,
        },
        200,
      );
    })
    .route("/api", createApiRoutes(ctx));
}

export function createApp(options: ServerContextOptions = {}) {
  const ctx = createServerContext(options);
  return createAppWithContext(ctx);
}

export function createServerRuntime(options: ServerContextOptions = {}) {
  const ctx = createServerContext(options);
  const app = createAppWithContext(ctx);
  return {
    app,
    ctx,
    close: () => {
      ctx.close();
    },
  };
}

export type AppType = ReturnType<typeof createApp>;
