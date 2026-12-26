import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CRITIC_TRIAGE_BUCKETS,
  REPLY_SCAFFOLD_IDS,
  detectAiSlop,
  evaluateReplyCap,
  lintReply,
  triageCriticComment,
  validateMovingTrainQuote,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { buildQuoteIntentUrl, buildReplyIntentUrl } from "@x-guru/core/xapi";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

interface ReplyToolArgs {
  action: "cap" | "lint" | "triage" | "log_reply" | "crm_upsert" | "crm_zero_pitch_dm";
  text?: string;
  parentPostText?: string;
  targetHandle?: string;
  targetXPostId?: string;
  scaffoldUsed?: (typeof REPLY_SCAFFOLD_IDS)[number];
  isMutual?: boolean;
  isDailyReplyTarget?: boolean;
  isStrangerRoom?: boolean;
  isMovingTrain?: boolean;
  criticTriageBucket?: (typeof CRITIC_TRIAGE_BUCKETS)[number];
  isAbusiveOverride?: boolean;
  buildingWhatNotes?: string;
  displayName?: string;
  dwellSeconds?: number;
}

function handleReplyMutation(db: XguruDatabaseHandle, nowIso: string, args: ReplyToolArgs) {
  if (args.targetHandle === undefined) {
    throw new Error(`${args.action} requires targetHandle.`);
  }
  if (args.action === "log_reply") {
    if (args.text === undefined) {
      throw new Error("log_reply requires text.");
    }
    const logged = db.repos.engagement.logReply({
      targetHandle: args.targetHandle,
      targetXPostId: args.targetXPostId ?? null,
      replyBody: args.text,
      scaffoldUsed: args.scaffoldUsed ?? null,
      isMutual: args.isMutual === true,
      isStrangerRoom: args.isStrangerRoom === true,
      isMovingTrain: args.isMovingTrain === true,
      criticTriageBucket: args.criticTriageBucket ?? null,
      dwellSeconds: args.dwellSeconds ?? null,
      repliedAt: nowIso,
    });
    return {
      ...logged,
      intentUrl:
        args.targetXPostId === undefined
          ? null
          : buildReplyIntentUrl({ inReplyTo: args.targetXPostId, text: args.text }),
    };
  }
  if (args.action === "crm_upsert") {
    return {
      contact: db.repos.engagement.upsertCrmContact({
        handle: args.targetHandle,
        displayName: args.displayName ?? null,
        isMutual: args.isMutual,
        isDailyReplyTarget: args.isDailyReplyTarget,
        buildingWhatNotes: args.buildingWhatNotes,
      }),
    };
  }
  return { contact: db.repos.engagement.recordZeroPitchDm(args.targetHandle, nowIso) };
}

function runReplyToolAction(db: XguruDatabaseHandle, nowIso: string, args: ReplyToolArgs) {
  if (args.action === "cap") {
    const summary = db.repos.engagement.getDailyReplyCount(nowIso.slice(0, 10));
    return { ...summary, evaluation: evaluateReplyCap(summary.count) };
  }
  if (args.action === "lint") {
    const text = args.text ?? "";
    return {
      lint: lintReply(text),
      aiSlop: detectAiSlop(text, { parentPostText: args.parentPostText }),
      intentUrl:
        args.targetXPostId === undefined
          ? null
          : buildReplyIntentUrl({ inReplyTo: args.targetXPostId, text }),
    };
  }
  if (args.action === "triage") {
    return triageCriticComment({
      text: args.text ?? "",
      isAbusiveOverride: args.isAbusiveOverride,
    });
  }
  return handleReplyMutation(db, nowIso, args);
}

function registerQuoteCoach(server: McpServer): void {
  server.registerTool(
    "xguru_quote_coach",
    {
      description:
        "Ch 14 Moving-Train 6-Point Quote Preflight Coach (<2h climbing) + offline x.com/intent URL.",
      inputSchema: {
        quoteText: z.string(),
        sourceAgeMinutes: z.number().min(0).default(30),
        sourceIsClimbing: z.boolean().default(true),
        topic: z.string().default("building"),
        topicHasPulse: z.boolean().default(true),
        canStayForFirst20Replies: z.boolean().default(true),
        quotePostUrl: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() => ({
        validation: validateMovingTrainQuote(args),
        intentUrl:
          args.quotePostUrl === undefined
            ? null
            : buildQuoteIntentUrl({ quotePostUrl: args.quotePostUrl, text: args.quoteText }),
      })),
  );
}

function registerReplyTools(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_reply_tools",
    {
      description:
        "Human-in-the-loop Reply & CRM tools: cap check (<80/day), lint, triage, human reply log & CRM upsert (NEVER auto-replies).",
      inputSchema: {
        action: z.enum(["cap", "lint", "triage", "log_reply", "crm_upsert", "crm_zero_pitch_dm"]),
        text: z.string().optional(),
        parentPostText: z.string().optional(),
        targetHandle: z.string().optional(),
        targetXPostId: z.string().optional(),
        scaffoldUsed: z.enum(REPLY_SCAFFOLD_IDS).optional(),
        isMutual: z.boolean().optional(),
        isDailyReplyTarget: z.boolean().optional(),
        isStrangerRoom: z.boolean().optional(),
        isMovingTrain: z.boolean().optional(),
        criticTriageBucket: z.enum(CRITIC_TRIAGE_BUCKETS).optional(),
        isAbusiveOverride: z.boolean().optional(),
        buildingWhatNotes: z.string().optional(),
        displayName: z.string().optional(),
        dwellSeconds: z.number().int().min(0).optional(),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => runReplyToolAction(db, ctx.getNow().toISOString(), args)),
      ),
  );
}

export function registerRadarTools(server: McpServer, ctx: McpContext): void {
  registerQuoteCoach(server);
  registerReplyTools(server, ctx);
}
