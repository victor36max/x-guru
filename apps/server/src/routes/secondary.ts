import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import { createChartsRoutes } from "./charts.js";
import { createLabRoutes } from "./lab.js";
import { createRadarRoutes } from "./radar.js";
import { createVaultRoutes } from "./vault.js";
import { createXApiRoutes } from "./xapi.js";

export function createSecondaryApiRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/charts", createChartsRoutes(ctx))
    .route("/vault", createVaultRoutes(ctx))
    .route("/radar", createRadarRoutes(ctx))
    .route("/lab", createLabRoutes(ctx))
    .route("/xapi", createXApiRoutes(ctx));
}
