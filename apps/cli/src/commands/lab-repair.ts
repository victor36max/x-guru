import {
  EXPERIMENT_REPAIR_KEYS,
  POST_SHAPES,
  calculateMedian,
  diagnoseRepairRows,
} from "@x-guru/core";
import type { Command } from "commander";
import { type CliContext, parseEnumValue, parseOptionalNumber } from "../context.js";

function registerRepair(program: Command, ctx: CliContext): void {
  program
    .command("repair")
    .description("Ch 22 8-Row Diagnostic Repair Table")
    .command("diagnose")
    .description("Diagnose current symptoms against Ch 22 8-Row Repair Table")
    .option("--median-views <n>", "Current median views")
    .option("--prev-median-views <n>", "Previous median views")
    .option("--follow-rate <n>", "Follows per view ratio")
    .option("--bookmark-rate <n>", "Bookmarks per view ratio")
    .option("--likes <n>", "Recent likes")
    .option("--replies <n>", "Recent replies")
    .option("--unique-repliers <n>", "Unique repliers")
    .option("--single-hit", "Had one hit then nothing")
    .option("--hate-app", "Hating opening the app")
    .action(
      (
        opts: {
          medianViews?: string;
          prevMedianViews?: string;
          followRate?: string;
          bookmarkRate?: string;
          likes?: string;
          replies?: string;
          uniqueRepliers?: string;
          singleHit?: boolean;
          hateApp?: boolean;
        },
        cmd: Command,
      ) => {
        const result = ctx.withDb(cmd, (db) => {
          const published = db.repos.posts.listPosts({ status: "published" });
          const fallbackMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
          return diagnoseRepairRows({
            medianViews: parseOptionalNumber(opts.medianViews, "median-views") ?? fallbackMedian,
            previousMedianViews: parseOptionalNumber(opts.prevMedianViews, "prev-median-views"),
            followRate: parseOptionalNumber(opts.followRate, "follow-rate"),
            bookmarkToViewRate: parseOptionalNumber(opts.bookmarkRate, "bookmark-rate"),
            likesCount: parseOptionalNumber(opts.likes, "likes"),
            repliesCount: parseOptionalNumber(opts.replies, "replies"),
            uniqueRepliersLast10Posts: parseOptionalNumber(opts.uniqueRepliers, "unique-repliers"),
            hasSingleHitWithoutRepeatFormat: opts.singleHit === true,
            hatesOpeningApp: opts.hateApp === true,
          });
        });
        ctx.emit(cmd, result, `Repair: primary=${result.primaryMatch?.key ?? "none"}`);
      },
    );
}

function registerExperimentStart(expCmd: Command, ctx: CliContext): void {
  expCmd
    .command("start")
    .description("Start a locked 1-variable 10-post experiment")
    .requiredOption("--repair-key <key>", "Repair row key")
    .requiredOption("--hypothesis <text>", "Experiment hypothesis")
    .requiredOption("--variable <text>", "Single variable being changed")
    .option("--shape <shape>", "Locked shape")
    .option("--target <n>", "Target post count", "10")
    .option("--before-median <n>", "Before-cohort median views")
    .action(
      (
        opts: {
          repairKey: string;
          hypothesis: string;
          variable: string;
          shape?: string;
          target: string;
          beforeMedian?: string;
        },
        cmd: Command,
      ) => {
        const repairRowKey = parseEnumValue(opts.repairKey, EXPERIMENT_REPAIR_KEYS, "repair-key");
        if (repairRowKey === undefined) {
          throw new Error("repair-key is required.");
        }
        const lockedShape =
          opts.shape === undefined
            ? null
            : (parseEnumValue(opts.shape, POST_SHAPES, "shape") ?? null);
        const experiment = ctx.withDb(cmd, (db) =>
          db.repos.operations.startExperiment({
            repairRowKey,
            hypothesis: opts.hypothesis,
            variableChanged: opts.variable,
            lockedShape,
            targetPosts: parseOptionalNumber(opts.target, "target") ?? 10,
            beforeMedian: parseOptionalNumber(opts.beforeMedian, "before-median") ?? null,
          }),
        );
        ctx.emit(cmd, { experiment }, `Started experiment ${experiment.id}.`);
      },
    );
}

function registerExperimentStatusAndLog(expCmd: Command, ctx: CliContext): void {
  expCmd
    .command("status")
    .description("Show active 1-variable experiment and history")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => ({
        active: db.repos.operations.getActiveExperiment() ?? null,
        history: db.repos.operations.listExperiments(),
      }));
      ctx.emit(cmd, payload, `Active experiment: ${payload.active?.id ?? "none"}`);
    });

  expCmd
    .command("log [postId]")
    .description("Record a post against active experiment, or complete/abort it")
    .option("--id <experimentId>", "Experiment ID")
    .option("--complete", "Complete experiment")
    .option("--after-median <n>", "After-cohort median views")
    .option("--abort", "Abort experiment")
    .action(
      (
        postId: string | undefined,
        opts: { id?: string; complete?: boolean; afterMedian?: string; abort?: boolean },
        cmd: Command,
      ) => {
        const experiment = ctx.withDb(cmd, (db) => {
          const targetId = opts.id ?? db.repos.operations.getActiveExperiment()?.id;
          if (targetId === undefined) {
            throw new Error("No active experiment found.");
          }
          if (opts.abort === true) {
            return db.repos.operations.abortExperiment(targetId);
          }
          if (opts.complete === true) {
            return db.repos.operations.completeExperiment(
              targetId,
              parseOptionalNumber(opts.afterMedian, "after-median") ?? null,
            );
          }
          if (postId === undefined || postId.trim().length === 0) {
            throw new Error("Provide <postId>, or pass --complete / --abort.");
          }
          return db.repos.operations.recordExperimentPost(targetId, postId);
        });
        ctx.emit(cmd, { experiment }, `Experiment ${experiment.id}: ${experiment.status}`);
      },
    );
}

export function registerLabRepairCommands(program: Command, ctx: CliContext): void {
  registerRepair(program, ctx);
  const expCmd = program
    .command("experiment")
    .description("Ch 22 1-Variable 10-Post Experiment Tracker");
  registerExperimentStart(expCmd, ctx);
  registerExperimentStatusAndLog(expCmd, ctx);
}
