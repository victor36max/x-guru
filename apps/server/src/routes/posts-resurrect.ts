import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import { asOptString, handleRouteError, jsonValidator, parseEnum } from "../http-utils.js";

export interface ResurrectPostRequest {
  readonly mode?: "verbatim" | "new_hook";
  readonly customFirstLine?: string;
}

const RESURRECT_MODES = ["verbatim", "new_hook"] as const;

function parseResurrectBody(body: Record<string, unknown>): ResurrectPostRequest {
  return {
    mode: parseEnum(asOptString(body, "mode"), RESURRECT_MODES, "resurrect mode"),
    customFirstLine: asOptString(body, "customFirstLine"),
  };
}

export function createPostResurrectRoute(ctx: ServerContext) {
  return new Hono().post(
    "/:id/resurrect",
    jsonValidator<ResurrectPostRequest>(parseResurrectBody),
    (c) => {
      try {
        const input = c.req.valid("json");
        const result = ctx.getDb().repos.posts.recordResurrectionRetry(c.req.param("id"), {
          mode: input.mode,
          customFirstLine: input.customFirstLine,
          nowIso: ctx.now().toISOString(),
        });
        ctx.emitMutation("posts", "resurrect", result.retryPost.id);
        return c.json(result, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    },
  );
}
