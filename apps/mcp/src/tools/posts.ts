import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type ChartSpec, renderChartPng, validateChartSpec } from "@x-guru/charts";
import {
  POST_KINDS,
  POST_SHAPES,
  evaluatePublishGate,
  evaluateSelfCompetitionSpacing,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { buildOfflinePublishPack, createHumanPublishConfirmationToken } from "@x-guru/core/xapi";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

const CHART_KINDS = new Set([
  "quadrant",
  "unfair_ranking",
  "before_after",
  "price_breakdown",
  "table",
]);

function isChartSpec(value: unknown): value is ChartSpec {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const kind: unknown = Reflect.get(value, "kind");
  const title: unknown = Reflect.get(value, "title");
  const watermark: unknown = Reflect.get(value, "watermarkHandle");
  return (
    typeof kind === "string" &&
    CHART_KINDS.has(kind) &&
    typeof title === "string" &&
    typeof watermark === "string"
  );
}

interface PostWorkflowArgs {
  action: "create_scratch" | "five_checks_gate" | "queue_spacing";
  postId?: string;
  body?: string;
  kind?: (typeof POST_KINDS)[number];
  shape?: (typeof POST_SHAPES)[number];
  topicPillarId?: string;
  sendabilityWho?: string;
  sendabilityWhy?: string;
  seededFirstComment?: string;
  deliberateOmission?: string;
  strangerLegible?: boolean;
  stopForLineOne?: boolean;
  clearSendability?: boolean;
  onlyIKnowDetail?: boolean;
  stayAndAnswerTwoHours?: boolean;
  readAloudConfirmed?: boolean;
  scheduledFor?: string;
}

function handleGateAction(db: XguruDatabaseHandle, postId: string, args: PostWorkflowArgs) {
  const checks = {
    strangerLegible: args.strangerLegible === true,
    stopForLineOne: args.stopForLineOne === true,
    clearSendability: args.clearSendability === true,
    onlyIKnowDetail: args.onlyIKnowDetail === true,
    stayAndAnswerTwoHours: args.stayAndAnswerTwoHours === true,
  };
  const readAloud = args.readAloudConfirmed === true;
  const gateResult = evaluatePublishGate({
    strangerUnderstands: checks.strangerLegible,
    stopForFirstLine: checks.stopForLineOne,
    clearSenderAndRecipient: checks.clearSendability,
    onlyIKnowDetail: checks.onlyIKnowDetail,
    canStayAndAnswer: checks.stayAndAnswerTwoHours,
    readAloudConfirmed: readAloud,
  });
  const post = db.repos.posts.recordFiveChecksGate(postId, checks, readAloud);
  const replyText = post.splitLinkReply ?? post.seededFirstComment;
  return {
    post,
    gateResult,
    humanConfirmationToken: post.gatePassed
      ? createHumanPublishConfirmationToken(post.id, post.body, replyText)
      : null,
    offlinePack: post.gatePassed
      ? buildOfflinePublishPack({ mainPost: post.body, replyText })
      : null,
  };
}

function runPostWorkflowAction(db: XguruDatabaseHandle, nowMs: number, args: PostWorkflowArgs) {
  if (args.action === "create_scratch") {
    if (args.body === undefined || args.body.trim().length === 0) {
      throw new Error("create_scratch requires body.");
    }
    return {
      post: db.repos.posts.createScratchPost({
        kind: args.kind ?? "original",
        shape: args.shape ?? null,
        topicPillarId: args.topicPillarId ?? null,
        body: args.body,
        sendabilityWho: args.sendabilityWho ?? null,
        sendabilityWhy: args.sendabilityWhy ?? null,
        seededFirstComment: args.seededFirstComment ?? null,
        deliberateOmission: args.deliberateOmission ?? null,
      }),
    };
  }
  if (args.postId === undefined) {
    throw new Error(`${args.action} requires postId.`);
  }
  if (args.action === "five_checks_gate") {
    return handleGateAction(db, args.postId, args);
  }
  const scheduledFor = args.scheduledFor ?? new Date(nowMs + 2 * 3_600_000).toISOString();
  const post = db.repos.posts.queuePostForSpacing(args.postId, scheduledFor);
  const timestamps = db.repos.posts
    .listPosts({ status: "spaced_queue" })
    .map((p) => Date.parse(p.scheduledFor ?? p.createdAt))
    .filter((ms) => !Number.isNaN(ms));
  return { post, spacing: evaluateSelfCompetitionSpacing(timestamps) };
}

function executeChartRenderTool(
  ctx: McpContext,
  args: { spec: Record<string, unknown>; outPath?: string; postId?: string; saveAsset?: boolean },
) {
  if (!isChartSpec(args.spec)) {
    throw new Error("Invalid ChartSpec: requires kind, title, and watermarkHandle.");
  }
  const spec = args.spec;
  const qa = validateChartSpec(spec);
  if (!qa.ok) {
    throw new Error(`Chart spec failed QA: ${qa.issues.map((i) => i.code).join(", ")}`);
  }
  const rendered = renderChartPng(spec);
  let writtenPath: string | null = null;
  if (args.outPath !== undefined && args.outPath.trim().length > 0) {
    writtenPath = resolve(args.outPath);
    mkdirSync(dirname(writtenPath), { recursive: true });
    writeFileSync(writtenPath, rendered.png);
  }
  const savedAsset =
    args.saveAsset === true || args.postId !== undefined
      ? ctx.withDb((db) =>
          db.repos.posts.createVisualAsset({
            postId: args.postId ?? null,
            templateType: spec.kind,
            title: spec.title,
            specJson: {
              subtitle: spec.subtitle,
              items: [],
              theme: spec.theme === "porcelain" ? "porcelain_white" : "midnight_enamel",
            },
            watermarkHandle: qa.normalizedWatermark,
            disclaimerText: spec.disclaimer,
            widthPx: rendered.width,
            heightPx: rendered.height,
            renderedPngPath: writtenPath,
          }),
        )
      : null;
  return {
    kind: spec.kind,
    width: rendered.width,
    height: rendered.height,
    pngBytes: rendered.png.byteLength,
    outPath: writtenPath,
    qa,
    savedAsset,
  };
}

export function registerPostAndChartTools(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_post_workflow",
    {
      description:
        "Strict-HITL post workflow: create 24h scratchpad, run 5-Check Publish Gate, or queue gated post. NEVER auto-publishes.",
      inputSchema: {
        action: z.enum(["create_scratch", "five_checks_gate", "queue_spacing"]),
        postId: z.string().optional(),
        body: z.string().optional(),
        kind: z.enum(POST_KINDS).optional(),
        shape: z.enum(POST_SHAPES).optional(),
        topicPillarId: z.string().optional(),
        sendabilityWho: z.string().optional(),
        sendabilityWhy: z.string().optional(),
        seededFirstComment: z.string().optional(),
        deliberateOmission: z.string().optional(),
        strangerLegible: z.boolean().optional(),
        stopForLineOne: z.boolean().optional(),
        clearSendability: z.boolean().optional(),
        onlyIKnowDetail: z.boolean().optional(),
        stayAndAnswerTwoHours: z.boolean().optional(),
        readAloudConfirmed: z.boolean().optional(),
        scheduledFor: z.string().optional(),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => runPostWorkflowAction(db, ctx.getNow().getTime(), args)),
      ),
  );

  server.registerTool(
    "xguru_chart_render",
    {
      description: "Render deterministic 2,000x2,000px SVG + PNG chart via @x-guru/charts.",
      inputSchema: {
        spec: z.record(z.string(), z.unknown()),
        outPath: z.string().optional(),
        postId: z.string().optional(),
        saveAsset: z.boolean().optional(),
      },
    },
    (args) => runSafeTool(() => executeChartRenderTool(ctx, args)),
  );
}
