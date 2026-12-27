import { type Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  type AgentModelSelection,
  AgentServiceError,
  type AgentTurnContextInput,
  type CreateAgentSessionInput,
  type RunAgentTurnInput,
  type UpdateAgentSessionModelInput,
} from "../agent/index.js";
import { THINKING_LEVEL_OPTIONS, isThinkingLevel } from "../ai/index.js";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptString,
  asRequiredString,
  handleRouteError,
  isPlainRecord,
  jsonValidator,
} from "../http-utils.js";

function parseThinkingLevelOpt(raw: unknown): (typeof THINKING_LEVEL_OPTIONS)[number] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== "string" || !isThinkingLevel(raw)) {
    throw new ValidationError(
      `thinkingLevel must be one of: ${THINKING_LEVEL_OPTIONS.join(", ")}.`,
    );
  }
  return raw;
}

function parseModelOverrideOpt(raw: unknown): AgentModelSelection | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("modelOverride must be an object with providerId and modelId.");
  }
  return {
    providerId: asRequiredString(raw, "providerId"),
    modelId: asRequiredString(raw, "modelId"),
  };
}

function parseTurnContextOpt(raw: unknown): AgentTurnContextInput | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("context must be an object.");
  }
  const extraRaw = raw["extra"];
  if (extraRaw !== undefined && !isPlainRecord(extraRaw)) {
    throw new ValidationError("context.extra must be an object.");
  }
  return {
    workspace: asOptString(raw, "workspace"),
    tab: asOptString(raw, "tab"),
    postId: asOptString(raw, "postId"),
    draftText: asOptString(raw, "draftText"),
    extra: extraRaw,
  };
}

function handleAgentError(c: Context, error: unknown): Response {
  if (error instanceof AgentServiceError) {
    if (error.kind === "not_found") {
      return c.json({ error: error.message }, 404);
    }
    if (error.kind === "conflict") {
      return c.json({ error: error.message }, 409);
    }
    return c.json({ error: error.message, code: error.code }, 400);
  }
  return handleRouteError(c, error);
}

function createSessionCrudRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/sessions", (c) => {
      try {
        return c.json({ sessions: ctx.getAgent().listSessions() }, 200);
      } catch (error) {
        return handleAgentError(c, error);
      }
    })
    .post(
      "/sessions",
      jsonValidator<CreateAgentSessionInput>((body) => ({
        title: asOptString(body, "title"),
        providerId: asOptString(body, "providerId"),
        modelId: asOptString(body, "modelId"),
        thinkingLevel: parseThinkingLevelOpt(body["thinkingLevel"]),
        skillId: asOptString(body, "skillId"),
      })),
      (c) => {
        try {
          return c.json({ session: ctx.getAgent().createSession(c.req.valid("json")) }, 201);
        } catch (error) {
          return handleAgentError(c, error);
        }
      },
    )
    .get("/sessions/:id", (c) => {
      try {
        const session = ctx.getAgent().getSession(c.req.param("id"));
        if (session === null) {
          return c.json({ error: `Agent session "${c.req.param("id")}" not found.` }, 404);
        }
        return c.json({ session }, 200);
      } catch (error) {
        return handleAgentError(c, error);
      }
    })
    .delete("/sessions/:id", (c) => {
      try {
        const id = c.req.param("id");
        if (!ctx.getAgent().deleteSession(id)) {
          return c.json({ error: `Agent session "${id}" not found.` }, 404);
        }
        return c.json({ ok: true, id }, 200);
      } catch (error) {
        return handleAgentError(c, error);
      }
    });
}

function precheckTurnRequest(
  ctx: ServerContext,
  c: Context,
  sessionId: string,
  input: RunAgentTurnInput,
): Response | null {
  const agent = ctx.getAgent();
  try {
    if (agent.getSession(sessionId) === null) {
      return c.json({ error: `Agent session "${sessionId}" not found.` }, 404);
    }
    if (input.modelOverride !== undefined) {
      agent.assertModelSelection(input.modelOverride);
    }
    return null;
  } catch (error) {
    return handleAgentError(c, error);
  }
}

function streamAgentTurnResponse(
  ctx: ServerContext,
  c: Context,
  sessionId: string,
  input: RunAgentTurnInput,
): Response {
  const precheckError = precheckTurnRequest(ctx, c, sessionId, input);
  if (precheckError !== null) {
    return precheckError;
  }
  const agent = ctx.getAgent();
  return streamSSE(c, async (stream) => {
    let seq = 0;
    const abortController = new AbortController();
    const triggerAbort = () => {
      abortController.abort();
    };
    stream.onAbort(triggerAbort);
    c.req.raw.signal.addEventListener("abort", triggerAbort, { once: true });
    try {
      await agent.runTurn(
        sessionId,
        input,
        async (evt) => {
          seq += 1;
          await stream.writeSSE({
            id: String(seq),
            event: evt.event,
            data: JSON.stringify(evt.data),
          });
        },
        abortController.signal,
      );
    } catch (error) {
      seq += 1;
      const msg = error instanceof Error ? error.message : String(error);
      const code = error instanceof AgentServiceError ? error.code : "error";
      await stream.writeSSE({
        id: String(seq),
        event: "error",
        data: JSON.stringify({ sessionId, code, message: msg }),
      });
    } finally {
      c.req.raw.signal.removeEventListener("abort", triggerAbort);
    }
  });
}

function createSessionControlRoutes(ctx: ServerContext) {
  return new Hono()
    .patch(
      "/sessions/:id/model",
      jsonValidator<UpdateAgentSessionModelInput>((body) => ({
        providerId: asOptString(body, "providerId"),
        modelId: asOptString(body, "modelId"),
        thinkingLevel: parseThinkingLevelOpt(body["thinkingLevel"]),
      })),
      async (c) => {
        try {
          const session = await ctx
            .getAgent()
            .updateSessionModel(c.req.param("id"), c.req.valid("json"));
          return c.json({ session }, 200);
        } catch (error) {
          return handleAgentError(c, error);
        }
      },
    )
    .post("/sessions/:id/abort", (c) => {
      try {
        const id = c.req.param("id");
        if (ctx.getAgent().getSession(id) === null) {
          return c.json({ error: `Agent session "${id}" not found.` }, 404);
        }
        return c.json(ctx.getAgent().abortSession(id), 200);
      } catch (error) {
        return handleAgentError(c, error);
      }
    })
    .post(
      "/sessions/:id/turns",
      jsonValidator<RunAgentTurnInput>((body) => ({
        message: asRequiredString(body, "message"),
        skillId: asOptString(body, "skillId"),
        context: parseTurnContextOpt(body["context"]),
        modelOverride: parseModelOverrideOpt(body["modelOverride"]),
        thinkingLevel: parseThinkingLevelOpt(body["thinkingLevel"]),
      })),
      (c) => streamAgentTurnResponse(ctx, c, c.req.param("id"), c.req.valid("json")),
    );
}

export function createAgentRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/skills", (c) => {
      try {
        return c.json(ctx.getAgent().listSkills(), 200);
      } catch (error) {
        return handleAgentError(c, error);
      }
    })
    .route("/", createSessionCrudRoutes(ctx))
    .route("/", createSessionControlRoutes(ctx));
}
