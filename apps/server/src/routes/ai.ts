import { Hono } from "hono";
import { THINKING_LEVEL_OPTIONS, isThinkingLevel } from "../ai/index.js";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptString,
  asQueryString,
  asRequiredString,
  asStringArray,
  handleRouteError,
  isPlainRecord,
  jsonValidator,
  queryValidator,
} from "../http-utils.js";
import { createAiAuthRoutes } from "./ai-auth.js";

export type { AnswerAuthRequest, StartAuthRequest } from "./ai-auth.js";

export interface SetApiKeyRequest {
  readonly apiKey: string;
  readonly env?: Record<string, string>;
}

export interface UpdateDefaultsRequest {
  readonly providerId?: string | null;
  readonly modelId?: string | null;
  readonly thinkingLevel?: (typeof THINKING_LEVEL_OPTIONS)[number];
}

export interface ExecutePiImportRequest {
  readonly overwrite?: boolean;
  readonly providerIds?: readonly string[];
}

function parseOptionalEnvMap(raw: unknown): Record<string, string> | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("env must be an object of string key/value pairs.");
  }
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== "string") {
      throw new ValidationError(`env.${k} must be a string.`);
    }
    env[k] = v;
  }
  return env;
}

function createProviderKeyRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/", async (c) => {
      try {
        const ai = ctx.getAi();
        return c.json({ providers: await ai.listProviders(), defaults: ai.getDefaults() }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post(
      "/:id/api-key",
      jsonValidator<SetApiKeyRequest>((body) => ({
        apiKey: asRequiredString(body, "apiKey"),
        env: parseOptionalEnvMap(body["env"]),
      })),
      async (c) => {
        try {
          const input = c.req.valid("json");
          const provider = await ctx
            .getAi()
            .setProviderApiKey(c.req.param("id"), input.apiKey, input.env);
          ctx.emitMutation("ai_providers", "set_api_key", provider.id);
          return c.json({ provider }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .delete("/:id/credential", async (c) => {
      try {
        const id = c.req.param("id");
        await ctx.getAi().deleteProviderCredential(id);
        ctx.emitMutation("ai_providers", "delete_credential", id);
        return c.json({ ok: true, providerId: ctx.getAi().resolveProviderId(id) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createCustomProviderRoutes(ctx: ServerContext) {
  return new Hono()
    .put("/custom/:id", async (c) => {
      try {
        const rawBody: unknown = await c.req.json();
        const provider = await ctx.getAi().upsertCustomProvider(c.req.param("id"), rawBody);
        ctx.emitMutation("ai_providers", "upsert_custom", provider.id);
        return c.json({ provider }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .delete("/custom/:id", async (c) => {
      try {
        const id = c.req.param("id");
        await ctx.getAi().deleteCustomProvider(id);
        ctx.emitMutation("ai_providers", "delete_custom", id);
        return c.json({ ok: true, providerId: id }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createModelsAndDefaultsRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/models",
      queryValidator((q): { readonly configuredOnly?: string; readonly providerId?: string } => ({
        configuredOnly: asQueryString(q, "configuredOnly"),
        providerId: asQueryString(q, "providerId"),
      })),
      async (c) => {
        try {
          const query = c.req.valid("query");
          const ai = ctx.getAi();
          const models = await ai.listModels({
            configuredOnly: query.configuredOnly !== "false",
            providerId: query.providerId,
          });
          return c.json({ models, defaults: ai.getDefaults() }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .patch(
      "/defaults",
      jsonValidator<UpdateDefaultsRequest>((body) => {
        const rawThinking = asOptString(body, "thinkingLevel");
        if (rawThinking !== undefined && !isThinkingLevel(rawThinking)) {
          throw new ValidationError(
            `thinkingLevel must be one of: ${THINKING_LEVEL_OPTIONS.join(", ")}.`,
          );
        }
        return {
          providerId: asNullableString(body, "providerId"),
          modelId: asNullableString(body, "modelId"),
          thinkingLevel: rawThinking,
        };
      }),
      (c) => {
        try {
          const defaults = ctx.getAi().updateDefaults(c.req.valid("json"));
          ctx.emitMutation("ai_defaults", "update");
          return c.json({ defaults }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

function createPiImportRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/import-pi/preview", async (c) => {
      try {
        return c.json(await ctx.getAi().previewPiImport(), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post(
      "/import-pi",
      jsonValidator<ExecutePiImportRequest>((body) => ({
        overwrite: asOptBoolean(body, "overwrite"),
        providerIds: asStringArray(body, "providerIds"),
      })),
      async (c) => {
        try {
          const result = await ctx.getAi().importFromPi(c.req.valid("json"));
          ctx.emitMutation("ai_providers", "import_pi");
          return c.json(result, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

export function createAiRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/auth", createAiAuthRoutes(ctx))
    .route("/providers", createProviderKeyRoutes(ctx).route("/", createCustomProviderRoutes(ctx)))
    .route("/", createModelsAndDefaultsRoutes(ctx))
    .route("/", createPiImportRoutes(ctx));
}

export function createOAuthCallbackRoutes(ctx: ServerContext) {
  return new Hono().get("/oauth/callback", (c) => {
    const result = ctx.getAi().handleOAuthCallback(c.req.url);
    return new Response(result.html, {
      status: result.status,
      headers: result.headers,
    });
  });
}
