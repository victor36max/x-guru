import { bool, int, num, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import { EXPERIMENT_REPAIR_KEYS, POST_SHAPES } from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

interface DailyOpsArgs {
  readonly action:
    | "log_daily"
    | "tomorrow_add"
    | "anchor_set"
    | "quest_complete"
    | "experiment_start"
    | "experiment_log"
    | "experiment_status";
  readonly date?: string;
  readonly followers?: number;
  readonly bestPostId?: string;
  readonly oneStrangeThing?: string;
  readonly line?: string;
  readonly anchor?: string;
  readonly questDay?: number;
  readonly notes?: string;
  readonly repairRowKey?: (typeof EXPERIMENT_REPAIR_KEYS)[number];
  readonly hypothesis?: string;
  readonly variableChanged?: string;
  readonly lockedShape?: (typeof POST_SHAPES)[number];
  readonly targetPosts?: number;
  readonly beforeMedian?: number;
  readonly experimentId?: string;
  readonly postId?: string;
  readonly complete?: boolean;
  readonly afterMedian?: number;
}

function handleExperimentAction(db: XguruDatabaseHandle, args: DailyOpsArgs) {
  if (args.action === "experiment_status") {
    return {
      payload: {
        active: db.repos.operations.getActiveExperiment() ?? null,
        history: db.repos.operations.listExperiments(),
      },
      mutated: false,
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
    const experiment = db.repos.operations.startExperiment({
      repairRowKey: args.repairRowKey,
      hypothesis: args.hypothesis,
      variableChanged: args.variableChanged,
      lockedShape: args.lockedShape ?? null,
      targetPosts: args.targetPosts ?? 10,
      beforeMedian: args.beforeMedian ?? null,
    });
    return { payload: { experiment }, mutated: true };
  }
  const expId = args.experimentId ?? db.repos.operations.getActiveExperiment()?.id;
  if (expId === undefined) {
    throw new Error("No active experiment found.");
  }
  if (args.complete === true) {
    return {
      payload: {
        experiment: db.repos.operations.completeExperiment(expId, args.afterMedian ?? null),
      },
      mutated: true,
    };
  }
  if (args.postId === undefined) {
    throw new Error("experiment_log requires postId (or complete=true).");
  }
  return {
    payload: { experiment: db.repos.operations.recordExperimentPost(expId, args.postId) },
    mutated: true,
  };
}

function runDailyOpsAction(db: XguruDatabaseHandle, today: string, args: DailyOpsArgs) {
  const date = args.date ?? today;
  if (args.action === "log_daily") {
    if (args.followers !== undefined) {
      db.repos.profile.updateProfile({ followerCount: args.followers });
    }
    const sprint = db.repos.operations.updateDailySprint(date, {
      followersSnapshot: args.followers,
      bestPostId: args.bestPostId,
      oneStrangeThing: args.oneStrangeThing,
    });
    return { payload: { sprint }, mutated: true };
  }
  if (args.action === "tomorrow_add") {
    if (args.line === undefined || args.line.trim().length === 0) {
      throw new Error("tomorrow_add requires line.");
    }
    return {
      payload: { sprint: db.repos.operations.addTomorrowLine(date, args.line.trim()) },
      mutated: true,
    };
  }
  if (args.action === "anchor_set") {
    if (args.anchor === undefined || args.anchor.trim().length === 0) {
      throw new Error("anchor_set requires anchor.");
    }
    return {
      payload: { profile: db.repos.profile.updateProfile({ offlineAnchor: args.anchor.trim() }) },
      mutated: true,
    };
  }
  if (args.action === "quest_complete") {
    if (args.questDay === undefined) {
      throw new Error("quest_complete requires questDay (1..30).");
    }
    const day = db.repos.operations.updateQuestDay(args.questDay, {
      status: "completed",
      notes: args.notes ?? null,
      evidencePostId: args.postId ?? null,
    });
    return { payload: { day }, mutated: true };
  }
  return handleExperimentAction(db, args);
}

export function createDailyOpsTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;

  const dailyOpsTool = defineXguruTool({
    name: "xguru_daily_ops",
    label: "Daily Ops & Experiments",
    description:
      "Record daily snapshot, Tomorrow's 3 Lines, offline anchor, quest completion, or 1-variable experiments.",
    parameters: obj({
      action: oneOf([
        "log_daily",
        "tomorrow_add",
        "anchor_set",
        "quest_complete",
        "experiment_start",
        "experiment_log",
        "experiment_status",
      ] as const),
      date: opt(str()),
      followers: opt(int({ minimum: 0 })),
      bestPostId: opt(str()),
      oneStrangeThing: opt(str()),
      line: opt(str()),
      anchor: opt(str()),
      questDay: opt(int({ minimum: 1, maximum: 30 })),
      notes: opt(str()),
      repairRowKey: opt(oneOf(EXPERIMENT_REPAIR_KEYS)),
      hypothesis: opt(str()),
      variableChanged: opt(str()),
      lockedShape: opt(oneOf(POST_SHAPES)),
      targetPosts: opt(int({ minimum: 1 })),
      beforeMedian: opt(num({ minimum: 0 })),
      experimentId: opt(str()),
      postId: opt(str()),
      complete: opt(bool()),
      afterMedian: opt(num({ minimum: 0 })),
    }),
    run: (args) => {
      const result = runDailyOpsAction(ctx.getDb(), ctx.now().toISOString().slice(0, 10), args);
      if (result.mutated) {
        ctx.emitMutation("operations", args.action);
      }
      return result.payload;
    },
  });

  return [dailyOpsTool];
}
