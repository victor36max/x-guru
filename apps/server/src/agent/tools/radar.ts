import { bool, int, num, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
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
import type { ServerContext } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

interface ReplyToolArgs {
  readonly action: "cap" | "lint" | "triage" | "log_reply" | "crm_upsert" | "crm_zero_pitch_dm";
  readonly text?: string;
  readonly parentPostText?: string;
  readonly targetHandle?: string;
  readonly targetXPostId?: string;
  readonly scaffoldUsed?: (typeof REPLY_SCAFFOLD_IDS)[number];
  readonly isMutual?: boolean;
  readonly isDailyReplyTarget?: boolean;
  readonly isStrangerRoom?: boolean;
  readonly isMovingTrain?: boolean;
  readonly criticTriageBucket?: (typeof CRITIC_TRIAGE_BUCKETS)[number];
  readonly isAbusiveOverride?: boolean;
  readonly buildingWhatNotes?: string;
  readonly displayName?: string;
  readonly dwellSeconds?: number;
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
      payload: {
        ...logged,
        intentUrl:
          args.targetXPostId === undefined
            ? null
            : buildReplyIntentUrl({ inReplyTo: args.targetXPostId, text: args.text }),
      },
      mutated: true,
    };
  }
  if (args.action === "crm_upsert") {
    return {
      payload: {
        contact: db.repos.engagement.upsertCrmContact({
          handle: args.targetHandle,
          displayName: args.displayName ?? null,
          isMutual: args.isMutual,
          isDailyReplyTarget: args.isDailyReplyTarget,
          buildingWhatNotes: args.buildingWhatNotes,
        }),
      },
      mutated: true,
    };
  }
  return {
    payload: { contact: db.repos.engagement.recordZeroPitchDm(args.targetHandle, nowIso) },
    mutated: true,
  };
}

function runReplyToolAction(db: XguruDatabaseHandle, nowIso: string, args: ReplyToolArgs) {
  if (args.action === "cap") {
    const summary = db.repos.engagement.getDailyReplyCount(nowIso.slice(0, 10));
    return { payload: { ...summary, evaluation: evaluateReplyCap(summary.count) }, mutated: false };
  }
  if (args.action === "lint") {
    const text = args.text ?? "";
    return {
      payload: {
        lint: lintReply(text),
        aiSlop: detectAiSlop(text, { parentPostText: args.parentPostText }),
        intentUrl:
          args.targetXPostId === undefined
            ? null
            : buildReplyIntentUrl({ inReplyTo: args.targetXPostId, text }),
      },
      mutated: false,
    };
  }
  if (args.action === "triage") {
    return {
      payload: triageCriticComment({
        text: args.text ?? "",
        isAbusiveOverride: args.isAbusiveOverride,
      }),
      mutated: false,
    };
  }
  return handleReplyMutation(db, nowIso, args);
}

function makeQuoteCoachTool(): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_quote_coach",
    label: "Moving-Train Quote Coach",
    description:
      "Ch 14 Moving-Train 6-Point Quote Preflight Coach (<2h climbing) + offline x.com/intent URL.",
    parameters: obj({
      quoteText: str(),
      sourceAgeMinutes: opt(num({ minimum: 0 })),
      sourceIsClimbing: opt(bool()),
      topic: opt(str()),
      topicHasPulse: opt(bool()),
      canStayForFirst20Replies: opt(bool()),
      sourceQuotesCount: opt(int({ minimum: 0 })),
      sourceViews: opt(int({ minimum: 0 })),
      quotePostUrl: opt(str()),
    }),
    run: (args) => ({
      validation: validateMovingTrainQuote({
        quoteText: args.quoteText,
        sourceAgeMinutes: args.sourceAgeMinutes ?? 30,
        sourceIsClimbing: args.sourceIsClimbing ?? true,
        topic: args.topic ?? "building",
        topicHasPulse: args.topicHasPulse ?? true,
        canStayForFirst20Replies: args.canStayForFirst20Replies ?? true,
        sourceQuotesCount: args.sourceQuotesCount,
        sourceViews: args.sourceViews,
      }),
      intentUrl:
        args.quotePostUrl === undefined
          ? null
          : buildQuoteIntentUrl({ quotePostUrl: args.quotePostUrl, text: args.quoteText }),
    }),
  });
}

function makeReplyTools(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_reply_tools",
    label: "Reply & CRM Tools (HITL)",
    description:
      "Human-in-the-loop Reply & CRM tools: cap check (<80/day), lint, triage, human reply log & CRM upsert (NEVER auto-replies).",
    parameters: obj({
      action: oneOf([
        "cap",
        "lint",
        "triage",
        "log_reply",
        "crm_upsert",
        "crm_zero_pitch_dm",
      ] as const),
      text: opt(str()),
      parentPostText: opt(str()),
      targetHandle: opt(str()),
      targetXPostId: opt(str()),
      scaffoldUsed: opt(oneOf(REPLY_SCAFFOLD_IDS)),
      isMutual: opt(bool()),
      isDailyReplyTarget: opt(bool()),
      isStrangerRoom: opt(bool()),
      isMovingTrain: opt(bool()),
      criticTriageBucket: opt(oneOf(CRITIC_TRIAGE_BUCKETS)),
      isAbusiveOverride: opt(bool()),
      buildingWhatNotes: opt(str()),
      displayName: opt(str()),
      dwellSeconds: opt(int({ minimum: 0 })),
    }),
    run: (args) => {
      const result = runReplyToolAction(ctx.getDb(), ctx.now().toISOString(), args);
      if (result.mutated) {
        ctx.emitMutation("engagement", args.action, args.targetHandle);
      }
      return result.payload;
    },
  });
}

export function createRadarTools(deps: AgentToolDeps): XguruAgentTool[] {
  return [makeQuoteCoachTool(), makeReplyTools(deps.ctx)];
}
