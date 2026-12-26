import {
  EXPERIMENT_REPAIR_KEYS,
  POST_SHAPES,
  REPAIR_TABLE_ROWS,
  analyzeDualEngineFunnel,
  bucketPostsIntoBatches,
  diagnoseRepairRows,
  generateBinomialHitCurve,
} from "@x-guru/core";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asRequiredString,
  handleRouteError,
  parseNullableEnum,
  parseRequiredEnum,
  readJsonRecord,
} from "../http-utils.js";
import { evaluateAndSaveHealth } from "./lab-health.js";

function buildBatchesPayload(ctx: ServerContext) {
  const published = ctx.getDb().repos.posts.listPosts({ status: "published" });
  const batches = bucketPostsIntoBatches(
    published.map((p, index) => ({
      id: p.id,
      sequenceNumber: p.sequenceNumber ?? index + 1,
      views: p.views,
      bookmarks: p.bookmarks,
      follows: p.followsAttributed,
    })),
  );
  const dualEngine = analyzeDualEngineFunnel(
    published.map((p) => ({
      id: p.id,
      kind: p.kind === "intro" ? "intro" : p.shape === "list" ? "list" : "other",
      views: p.views,
      followsGained: p.followsAttributed,
    })),
  );
  return {
    totalPublished: published.length,
    batches,
    hitCurve: generateBinomialHitCurve(),
    dualEngine,
  };
}

function startExperimentFromBody(ctx: ServerContext, body: Record<string, unknown>) {
  const experiment = ctx.getDb().repos.operations.startExperiment({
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
  });
  ctx.emitMutation("experiments", "start", experiment.id);
  return experiment;
}

function createExperimentMutationRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/experiments/:id/posts", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const experiment = ctx
          .getDb()
          .repos.operations.recordExperimentPost(
            c.req.param("id"),
            asRequiredString(body, "postId"),
          );
        ctx.emitMutation("experiments", "record_post", experiment.id);
        return c.json({ experiment }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/experiments/:id/complete", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const experiment = ctx
          .getDb()
          .repos.operations.completeExperiment(
            c.req.param("id"),
            asOptNumber(body, "afterMedian") ?? null,
          );
        ctx.emitMutation("experiments", "complete", experiment.id);
        return c.json({ experiment }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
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
    .post("/experiments", async (c) => {
      try {
        return c.json({ experiment: startExperimentFromBody(ctx, await readJsonRecord(c)) }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .route("/", createExperimentMutationRoutes(ctx));
}

function createHealthAndConversionRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/health", (c) => {
      const db = ctx.getDb();
      return c.json(
        {
          latest: db.repos.operations.getLatestHealthAudit() ?? null,
          history: db.repos.operations.listHealthAudits(),
        },
        200,
      );
    })
    .post("/health", async (c) => {
      try {
        return c.json(evaluateAndSaveHealth(ctx, await readJsonRecord(c)), 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .get("/conversions", (c) =>
      c.json(
        {
          conversions: ctx
            .getDb()
            .repos.operations.listOffPlatformConversions(c.req.query("sourcePostId")),
        },
        200,
      ),
    )
    .post("/conversions", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const conversion = ctx.getDb().repos.operations.logOffPlatformConversion({
          sourcePostId: asNullableString(body, "sourcePostId"),
          destinationUrl: asRequiredString(body, "destinationUrl"),
          utmCampaign: asNullableString(body, "utmCampaign"),
          clicks: asOptNumber(body, "clicks"),
          signups: asOptNumber(body, "signups"),
          revenueUsd: asOptNumber(body, "revenueUsd"),
          notes: asNullableString(body, "notes"),
        });
        ctx.emitMutation("off_platform_conversions", "create", conversion.id);
        return c.json({ conversion }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

export function createLabRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createExperimentRoutes(ctx))
    .route("/", createHealthAndConversionRoutes(ctx))
    .get("/batches", (c) => c.json(buildBatchesPayload(ctx), 200))
    .get("/repair", (c) => c.json({ rows: REPAIR_TABLE_ROWS }, 200))
    .post("/repair/diagnose", async (c) => {
      try {
        const body = await readJsonRecord(c);
        return c.json(
          diagnoseRepairRows({
            medianViews: asOptNumber(body, "medianViews") ?? 0,
            previousMedianViews: asOptNumber(body, "previousMedianViews"),
            followRate: asOptNumber(body, "followRate"),
            bookmarkToViewRate: asOptNumber(body, "bookmarkToViewRate"),
            likesCount: asOptNumber(body, "likesCount"),
            repliesCount: asOptNumber(body, "repliesCount"),
            uniqueRepliersLast10Posts: asOptNumber(body, "uniqueRepliersLast10Posts"),
            hasSingleHitWithoutRepeatFormat: asOptBoolean(body, "hasSingleHitWithoutRepeatFormat"),
            hatesOpeningApp: asOptBoolean(body, "hatesOpeningApp"),
          }),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
