import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { Hono } from "hono";
import { type ServerContext, type ServerContextOptions, createServerContext } from "./context.js";
import { createApiRoutes } from "./routes/index.js";
import { attachStaticWebRoutes } from "./static-web.js";

export type {
  LiveAuditionItem,
  LiveSnapshot,
  ServerContext,
  ServerContextOptions,
} from "./context.js";
export type {
  AgentUiCommandAction,
  AgentUiCommandEnvelope,
  ServerSseEvent,
  ServerSseEventType,
} from "./events-bus.js";

export function createAppWithContext(ctx: ServerContext) {
  const app = new Hono()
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

  if (ctx.webDistDir !== undefined && ctx.webDistDir.trim().length > 0) {
    attachStaticWebRoutes(app, ctx.webDistDir);
  }

  return app;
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
