import {
  EXPERIMENT_REPAIR_KEYS,
  POST_SHAPES,
  X_UNDER_THE_HOOD_URL,
  scanBioAndPinnedLinks,
} from "@x-guru/core";
import type { LogOffPlatformConversionInput, StartExperimentInput } from "@x-guru/core/db";
import { Hono } from "hono";
import { type ServerContext, resolvePinnedPostText } from "../context.js";
import {
  asNullableString,
  asOptNumber,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseNullableEnum,
  parseRequiredEnum,
  queryValidator,
} from "../http-utils.js";
import { createLabDiagnosticsRoutes } from "./lab-diagnostics.js";
import {
  type SaveHealthAuditRequest,
  evaluateAndSaveHealth,
  parseSaveHealthAuditBody,
} from "./lab-health.js";

function parseStartExperiment(body: Record<string, unknown>): StartExperimentInput {
  return {
    repairRowKey: parseRequiredEnum(
      asRequiredString(body, "repairRowKey"),
      EXPERIMENT_REPAIR_KEYS,
      "repairRowKey",
    ),
    hypothesis: asRequiredString(body, "hypothesis"),
    variableChanged: asRequiredString(body, "variableChanged"),
    lockedShape: parseNullableEnum(
      asNullableString(body, "lockedShape"),
      POST_SHAPES,
      "lockedShape",
    ),
    targetPosts: asOptNumber(body, "targetPosts"),
    beforeMedian: asOptNumber(body, "beforeMedian") ?? null,
  };
}

function createExperimentMutationRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/experiments/:id/posts",
      jsonValidator<{ readonly postId: string }>((body) => ({
        postId: asRequiredString(body, "postId"),
      })),
      (c) => {
        try {
          const experiment = ctx
            .getDb()
            .repos.operations.recordExperimentPost(c.req.param("id"), c.req.valid("json").postId);
          ctx.emitMutation("experiments", "record_post", experiment.id);
          return c.json({ experiment }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/experiments/:id/complete",
      jsonValidator<{ readonly afterMedian?: number | null }>((body) => ({
        afterMedian: asOptNumber(body, "afterMedian") ?? null,
      })),
      (c) => {
        try {
          const experiment = ctx
            .getDb()
            .repos.operations.completeExperiment(
              c.req.param("id"),
              c.req.valid("json").afterMedian ?? null,
            );
          ctx.emitMutation("experiments", "complete", experiment.id);
          return c.json({ experiment }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post("/experiments/:id/abort", (c) => {
      try {
        const experiment = ctx.getDb().repos.operations.abortExperiment(c.req.param("id"));
        ctx.emitMutation("experiments", "abort", experiment.id);
        return c.json({ experiment }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createExperimentRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/experiments", (c) => {
      const db = ctx.getDb();
      return c.json(
        {
          active: db.repos.operations.getActiveExperiment() ?? null,
          history: db.repos.operations.listExperiments(),
        },
        200,
      );
    })
    .post("/experiments", jsonValidator<StartExperimentInput>(parseStartExperiment), (c) => {
      try {
        const experiment = ctx.getDb().repos.operations.startExperiment(c.req.valid("json"));
        ctx.emitMutation("experiments", "start", experiment.id);
        return c.json({ experiment }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .route("/", createExperimentMutationRoutes(ctx));
}

function createHealthRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/health", (c) => {
      const db = ctx.getDb();
      const profile = db.repos.profile.getOrCreateProfile();
      const linkScan = scanBioAndPinnedLinks({
        bioText: profile.bio,
        pinnedPostText: resolvePinnedPostText(db),
      });
      return c.json(
        {
          latest: db.repos.operations.getLatestHealthAudit() ?? null,
          history: db.repos.operations.listHealthAudits(),
          linkScan,
          underTheHoodUrl: X_UNDER_THE_HOOD_URL,
        },
        200,
      );
    })
    .post("/health", jsonValidator<SaveHealthAuditRequest>(parseSaveHealthAuditBody), (c) => {
      try {
        return c.json(evaluateAndSaveHealth(ctx, c.req.valid("json")), 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createConversionRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/conversions",
      queryValidator((q): { readonly sourcePostId?: string } => ({
        sourcePostId: asQueryString(q, "sourcePostId"),
      })),
      (c) =>
        c.json(
          {
            conversions: ctx
              .getDb()
              .repos.operations.listOffPlatformConversions(c.req.valid("query").sourcePostId),
          },
          200,
        ),
    )
    .post(
      "/conversions",
      jsonValidator<LogOffPlatformConversionInput>((body) => ({
        sourcePostId: asNullableString(body, "sourcePostId"),
        destinationUrl: asRequiredString(body, "destinationUrl"),
        utmCampaign: asNullableString(body, "utmCampaign"),
        clicks: asOptNumber(body, "clicks"),
        signups: asOptNumber(body, "signups"),
        revenueUsd: asOptNumber(body, "revenueUsd"),
        notes: asNullableString(body, "notes"),
      })),
      (c) => {
        try {
          const conversion = ctx
            .getDb()
            .repos.operations.logOffPlatformConversion(c.req.valid("json"));
          ctx.emitMutation("off_platform_conversions", "create", conversion.id);
          return c.json({ conversion }, 201);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

export function createLabRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createExperimentRoutes(ctx))
    .route("/", createHealthRoutes(ctx))
    .route("/", createConversionRoutes(ctx))
    .route("/", createLabDiagnosticsRoutes(ctx));
}
