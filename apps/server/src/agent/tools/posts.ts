import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { bool, int, map, obj, oneOf, opt, str, unknown } from "@earendil-works/pi-schema";
import { renderChartPng, validateChartSpec } from "@x-guru/charts";
import {
  POST_KINDS,
  POST_SHAPES,
  evaluatePublishGate,
  evaluateSelfCompetitionSpacing,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { buildOfflinePublishPack, createHumanPublishConfirmationToken } from "@x-guru/core/xapi";
import type { ServerContext } from "../../context.js";
import {
  parseAgentChartSpec,
  resolveConfinedChartOutPath,
  toVisualAssetSpec,
} from "./chart-spec.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

interface PostWorkflowArgs {
  readonly action: "create_scratch" | "five_checks_gate" | "queue_spacing";
  readonly postId?: string;
  readonly body?: string;
  readonly kind?: (typeof POST_KINDS)[number];
  readonly shape?: (typeof POST_SHAPES)[number];
  readonly topicPillarId?: string;
  readonly parentPostId?: string;
  readonly seriesName?: string;
  readonly seriesPart?: number;
  readonly sendabilityWho?: string;
  readonly sendabilityWhy?: string;
  readonly seededFirstComment?: string;
  readonly deliberateOmission?: string;
  readonly strangerLegible?: boolean;
  readonly stopForLineOne?: boolean;
  readonly clearSendability?: boolean;
  readonly onlyIKnowDetail?: boolean;
  readonly stayAndAnswerTwoHours?: boolean;
  readonly readAloudConfirmed?: boolean;
  readonly scheduledFor?: string;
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
        parentPostId: args.parentPostId ?? null,
        seriesName: args.seriesName ?? null,
        seriesPart: args.seriesPart ?? null,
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

function makePostWorkflowTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_post_workflow",
    label: "Post Workflow (HITL)",
    description:
      "Strict-HITL post workflow: create 24h scratchpad, run 5-Check Publish Gate, or queue gated post. NEVER auto-publishes.",
    parameters: obj({
      action: oneOf(["create_scratch", "five_checks_gate", "queue_spacing"] as const),
      postId: opt(str()),
      body: opt(str()),
      kind: opt(oneOf(POST_KINDS)),
      shape: opt(oneOf(POST_SHAPES)),
      topicPillarId: opt(str()),
      parentPostId: opt(str()),
      seriesName: opt(str()),
      seriesPart: opt(int({ minimum: 1 })),
      sendabilityWho: opt(str()),
      sendabilityWhy: opt(str()),
      seededFirstComment: opt(str()),
      deliberateOmission: opt(str()),
      strangerLegible: opt(bool()),
      stopForLineOne: opt(bool()),
      clearSendability: opt(bool()),
      onlyIKnowDetail: opt(bool()),
      stayAndAnswerTwoHours: opt(bool()),
      readAloudConfirmed: opt(bool()),
      scheduledFor: opt(str()),
    }),
    run: (args) => {
      const result = runPostWorkflowAction(ctx.getDb(), ctx.now().getTime(), args);
      ctx.emitMutation("posts", args.action, result.post.id);
      return result;
    },
  });
}

function writeChartFileIfRequested(
  dataDir: string,
  outPath: string | undefined,
  png: Uint8Array,
): string | null {
  if (outPath === undefined || outPath.trim().length === 0) {
    return null;
  }
  const writtenPath = resolveConfinedChartOutPath(dataDir, outPath);
  mkdirSync(dirname(writtenPath), { recursive: true });
  const tempPath = `${writtenPath}.${crypto.randomUUID()}.tmp`;
  writeFileSync(tempPath, png);
  renameSync(tempPath, writtenPath);
  return writtenPath;
}

function executeChartRender(
  deps: AgentToolDeps,
  args: {
    readonly spec: Record<string, unknown>;
    readonly outPath?: string;
    readonly postId?: string;
    readonly saveAsset?: boolean;
  },
) {
  const spec = parseAgentChartSpec(args.spec);
  const qa = validateChartSpec(spec);
  if (!qa.ok) {
    throw new Error(`Chart spec failed QA: ${qa.issues.map((i) => i.code).join(", ")}`);
  }
  const rendered = renderChartPng(spec);
  const writtenPath = writeChartFileIfRequested(deps.getDataDir(), args.outPath, rendered.png);
  const slideOrder =
    spec.kind === "field_guide_slide" ? spec.slideNumber : (spec.slideIndicator?.current ?? 1);
  const savedAsset =
    args.saveAsset === true || args.postId !== undefined
      ? deps.ctx.getDb().repos.posts.createVisualAsset({
          postId: args.postId ?? null,
          templateType: spec.kind,
          title: spec.title,
          specJson: toVisualAssetSpec(spec),
          watermarkHandle: qa.normalizedWatermark,
          disclaimerText: spec.disclaimer,
          widthPx: rendered.width,
          heightPx: rendered.height,
          renderedPngPath: writtenPath,
          carouselSlideOrder: slideOrder,
        })
      : null;
  if (savedAsset !== null) {
    deps.ctx.emitMutation("visual_assets", "create", savedAsset.id);
  }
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

function makeChartRenderTool(deps: AgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_chart_render",
    label: "Visual Chart Renderer",
    description:
      "Render deterministic 2,000x2,000px (or 1,600x2,000px 4:5 portrait field_guide_slide) SVG + PNG charts via @x-guru/charts (quadrant, unfair_ranking, before_after, price_breakdown, table, field_guide_slide). outPath is strictly confined inside XGURU_DATA_DIR.",
    parameters: obj({
      spec: map(unknown()),
      outPath: opt(str()),
      postId: opt(str()),
      saveAsset: opt(bool()),
    }),
    run: (args) => executeChartRender(deps, args),
  });
}

export function createPostAndChartTools(deps: AgentToolDeps): XguruAgentTool[] {
  return [makePostWorkflowTool(deps.ctx), makeChartRenderTool(deps)];
}
