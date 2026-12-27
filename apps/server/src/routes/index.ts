import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import { createAgentRoutes } from "./agent.js";
import { createAiRoutes, createOAuthCallbackRoutes } from "./ai.js";
import { createEventsRoutes } from "./events.js";
import { createPostsRoutes } from "./posts.js";
import { createProfileRoutes } from "./profile.js";
import { createSecondaryApiRoutes } from "./secondary.js";
import { createStudioRoutes } from "./studio.js";
import { createTodayRoutes } from "./today.js";

export function createApiRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/agent", createAgentRoutes(ctx))
    .route("/ai", createAiRoutes(ctx))
    .route("/auth", createOAuthCallbackRoutes(ctx))
    .route("/events", createEventsRoutes(ctx))
    .route("/profile", createProfileRoutes(ctx))
    .route("/today", createTodayRoutes(ctx))
    .route("/posts", createPostsRoutes(ctx))
    .route("/studio", createStudioRoutes(ctx))
    .route("/", createSecondaryApiRoutes(ctx));
}
