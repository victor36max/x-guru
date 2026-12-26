import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { EXPERIMENT_REPAIR_KEYS, POST_SHAPES } from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

interface DailyOpsArgs {
  action:
    | "log_daily"
    | "tomorrow_add"
    | "anchor_set"
    | "quest_complete"
    | "experiment_start"
    | "experiment_log"
    | "experiment_status";
  date?: string;
  followers?: number;
  bestPostId?: string;
  oneStrangeThing?: string;
  line?: string;
  anchor?: string;
  questDay?: number;
  notes?: string;
  repairRowKey?: (typeof EXPERIMENT_REPAIR_KEYS)[number];
  hypothesis?: string;
  variableChanged?: string;
  lockedShape?: (typeof POST_SHAPES)[number];
  targetPosts?: number;
  beforeMedian?: number;
  experimentId?: string;
  postId?: string;
  complete?: boolean;
  afterMedian?: number;
}

function handleExperimentAction(db: XguruDatabaseHandle, args: DailyOpsArgs) {
  if (args.action === "experiment_status") {
    return {
      active: db.repos.operations.getActiveExperiment() ?? null,
      history: db.repos.operations.listExperiments(),
    };
  }
  if (args.action === "experiment_start") {
    if (
      args.repairRowKey === undefined ||
      args.hypothesis === undefined ||
      args.variableChanged === undefined
    ) {
      throw new Error("experiment_start requires repairRowKey, hypothesis, and variableChanged.");
    }
    return {
      experiment: db.repos.operations.startExperiment({
        repairRowKey: args.repairRowKey,
        hypothesis: args.hypothesis,
        variableChanged: args.variableChanged,
        lockedShape: args.lockedShape ?? null,
        targetPosts: args.targetPosts ?? 10,
        beforeMedian: args.beforeMedian ?? null,
      }),
    };
  }
  const expId = args.experimentId ?? db.repos.operations.getActiveExperiment()?.id;
  if (expId === undefined) {
    throw new Error("No active experiment found.");
  }
  if (args.complete === true) {
    return { experiment: db.repos.operations.completeExperiment(expId, args.afterMedian ?? null) };
  }
  if (args.postId === undefined) {
    throw new Error("experiment_log requires postId (or complete=true).");
  }
  return { experiment: db.repos.operations.recordExperimentPost(expId, args.postId) };
}

function runDailyOpsAction(db: XguruDatabaseHandle, today: string, args: DailyOpsArgs) {
  const date = args.date ?? today;
  if (args.action === "log_daily") {
    if (args.followers !== undefined) {
      db.repos.profile.updateProfile({ followerCount: args.followers });
    }
    return {
      sprint: db.repos.operations.updateDailySprint(date, {
        followersSnapshot: args.followers,
        bestPostId: args.bestPostId,
        oneStrangeThing: args.oneStrangeThing,
      }),
    };
  }
  if (args.action === "tomorrow_add") {
    if (args.line === undefined || args.line.trim().length === 0) {
      throw new Error("tomorrow_add requires line.");
    }
    return { sprint: db.repos.operations.addTomorrowLine(date, args.line.trim()) };
  }
  if (args.action === "anchor_set") {
    if (args.anchor === undefined || args.anchor.trim().length === 0) {
      throw new Error("anchor_set requires anchor.");
    }
    return { profile: db.repos.profile.updateProfile({ offlineAnchor: args.anchor.trim() }) };
  }
  if (args.action === "quest_complete") {
    if (args.questDay === undefined) {
      throw new Error("quest_complete requires questDay (1..30).");
    }
    return {
      day: db.repos.operations.updateQuestDay(args.questDay, {
        status: "completed",
        notes: args.notes ?? null,
        evidencePostId: args.postId ?? null,
      }),
    };
  }
  return handleExperimentAction(db, args);
}

export function registerDailyOpsTools(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_daily_ops",
    {
      description:
        "Record daily snapshot, Tomorrow's 3 Lines, offline anchor, quest completion, or 1-variable experiments.",
      inputSchema: {
        action: z.enum([
          "log_daily",
          "tomorrow_add",
          "anchor_set",
          "quest_complete",
          "experiment_start",
          "experiment_log",
          "experiment_status",
        ]),
        date: z.string().optional(),
        followers: z.number().int().min(0).optional(),
        bestPostId: z.string().optional(),
        oneStrangeThing: z.string().optional(),
        line: z.string().optional(),
        anchor: z.string().optional(),
        questDay: z.number().int().min(1).max(30).optional(),
        notes: z.string().optional(),
        repairRowKey: z.enum(EXPERIMENT_REPAIR_KEYS).optional(),
        hypothesis: z.string().optional(),
        variableChanged: z.string().optional(),
        lockedShape: z.enum(POST_SHAPES).optional(),
        targetPosts: z.number().int().min(1).optional(),
        beforeMedian: z.number().min(0).optional(),
        experimentId: z.string().optional(),
        postId: z.string().optional(),
        complete: z.boolean().optional(),
        afterMedian: z.number().min(0).optional(),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => runDailyOpsAction(db, ctx.getNow().toISOString().slice(0, 10), args)),
      ),
  );
}
