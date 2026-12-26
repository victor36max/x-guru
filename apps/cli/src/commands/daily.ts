import { evaluateQuestProgress } from "@x-guru/core";
import type { Command } from "commander";
import { type CliContext, parseOptionalNumber } from "../context.js";

function registerQuest(program: Command, ctx: CliContext): void {
  const questCmd = program.command("quest").description("30-day zero-to-traction mission engine");
  questCmd
    .command("current")
    .description("Show active Day 1-30 quest mission and progress")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        const completed = db.repos.operations
          .getQuestProgress()
          .filter((r) => r.status === "completed")
          .map((r) => r.dayNumber);
        const summary = evaluateQuestProgress(completed);
        return { summary, current: summary.nextDay ?? null };
      });
      ctx.emit(cmd, payload, `Quest progress: ${String(payload.summary.completedCount)}/30`);
    });

  questCmd
    .command("complete <day>")
    .description("Mark a Day 1-30 quest mission completed")
    .option("--notes <text>", "Completion notes")
    .option("--post-id <id>", "Evidence post ID")
    .action((dayRaw: string, opts: { notes?: string; postId?: string }, cmd: Command) => {
      const dayNumber = Number(dayRaw);
      if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 30) {
        throw new RangeError("Quest day must be an integer between 1 and 30.");
      }
      const day = ctx.withDb(cmd, (db) =>
        db.repos.operations.updateQuestDay(dayNumber, {
          status: "completed",
          notes: opts.notes ?? null,
          evidencePostId: opts.postId ?? null,
        }),
      );
      ctx.emit(cmd, { day }, `Marked Quest Day ${String(day.dayNumber)} as completed.`);
    });
}

function registerLogDaily(program: Command, ctx: CliContext): void {
  program
    .command("log")
    .description("Daily logging commands")
    .command("daily")
    .description("Record 5-minute daily snapshot")
    .option("--date <YYYY-MM-DD>", "Sprint date")
    .option("--followers <n>", "Current follower count")
    .option("--best-post <id>", "Best post ID")
    .option("--strange <text>", "One strange thing noticed")
    .option("--block1", "Morning 20-min block done")
    .option("--block2", "Lunch 20-min block done")
    .option("--block3", "Evening 20-min block done")
    .option("--offline-anchor", "Offline grounding anchor done")
    .action(
      (
        opts: {
          date?: string;
          followers?: string;
          bestPost?: string;
          strange?: string;
          block1?: boolean;
          block2?: boolean;
          block3?: boolean;
          offlineAnchor?: boolean;
        },
        cmd: Command,
      ) => {
        const date = opts.date ?? ctx.getNow().toISOString().slice(0, 10);
        const followers = parseOptionalNumber(opts.followers, "followers");
        const sprint = ctx.withDb(cmd, (db) => {
          if (followers !== undefined) {
            db.repos.profile.updateProfile({ followerCount: Math.max(0, Math.round(followers)) });
          }
          return db.repos.operations.updateDailySprint(date, {
            followersSnapshot: followers,
            bestPostId: opts.bestPost,
            oneStrangeThing: opts.strange,
            block1Completed: opts.block1,
            block2Completed: opts.block2,
            block3Completed: opts.block3,
            offlineAnchorCompleted: opts.offlineAnchor,
          });
        });
        ctx.emit(cmd, { sprint }, `Logged daily snapshot for ${sprint.sprintDate}.`);
      },
    );
}

function registerTomorrowAndAnchor(program: Command, ctx: CliContext): void {
  program
    .command("tomorrow")
    .description("Tomorrow's 3-lines scratchpad")
    .command("add <line...>")
    .description("Add a line to Tomorrow's 3 Lines")
    .option("--date <YYYY-MM-DD>", "Sprint date")
    .action((lineParts: string[], opts: { date?: string }, cmd: Command) => {
      const line = lineParts.join(" ").trim();
      const date = opts.date ?? ctx.getNow().toISOString().slice(0, 10);
      const sprint = ctx.withDb(cmd, (db) => db.repos.operations.addTomorrowLine(date, line));
      ctx.emit(cmd, { sprint }, `Added tomorrow line: "${line}"`);
    });

  program
    .command("anchor")
    .description("Offline grounding anchor")
    .command("set <text...>")
    .description("Set the offline grounding anchor shown at 60-minute sprint close")
    .action((parts: string[], _opts, cmd: Command) => {
      const anchor = parts.join(" ").trim();
      const profile = ctx.withDb(cmd, (db) =>
        db.repos.profile.updateProfile({ offlineAnchor: anchor }),
      );
      ctx.emit(cmd, { profile }, `Offline grounding anchor updated: "${profile.offlineAnchor}"`);
    });
}

export function registerDailyCommands(program: Command, ctx: CliContext): void {
  registerQuest(program, ctx);
  registerLogDaily(program, ctx);
  registerTomorrowAndAnchor(program, ctx);
}
