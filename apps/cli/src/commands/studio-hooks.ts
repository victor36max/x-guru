import {
  HOOK_ARCHETYPES,
  HOOK_ARCHETYPE_IDS,
  POST_STARTERS,
  type PostStarterCategory,
  checkDishwasherClarity,
  checkHookPayoff,
  classifyStrangerPost,
  detectAiSlop,
  detectUnimpressedPersonMilestone,
  evaluateFiveLineHooks,
  fillHookFrame,
  getPostStartersByCategory,
  getStarterTestingProgress,
} from "@x-guru/core";
import { buildContextInjectedAiPrompt } from "@x-guru/core/ai";
import type { Command } from "commander";
import {
  type CliContext,
  parseCsvValues,
  parseEnumValue,
  parseOptionalNumber,
} from "../context.js";

const STARTER_CATEGORIES: readonly PostStarterCategory[] = [
  "from_your_life",
  "from_your_work",
  "about_them",
  "to_start_an_argument",
];

function registerStartersList(startersCmd: Command, ctx: CliContext): void {
  startersCmd
    .command("list")
    .description("List all 40 Post Starters and N/40 tested progress")
    .option("--category <cat>", "Category filter")
    .action((opts: { category?: string }, cmd: Command) => {
      const category = parseEnumValue(opts.category, STARTER_CATEGORIES, "starter category");
      const payload = ctx.withDb(cmd, (db) => {
        const testedIds = db.repos.posts
          .listPosts()
          .map((p) => p.starterId)
          .filter((id): id is string => id !== null);
        return {
          starters: category === undefined ? POST_STARTERS : getPostStartersByCategory(category),
          progress: getStarterTestingProgress(testedIds),
        };
      });
      ctx.emit(cmd, payload, `Starters: ${String(payload.starters.length)} shown.`);
    });
}

function registerStartersPick(startersCmd: Command, ctx: CliContext): void {
  startersCmd
    .command("pick")
    .description("Pick a starter and suggest matching Story Bank cards + locked 3 topics")
    .option("--id <starterId>", "Specific starter ID")
    .option("--category <cat>", "Category filter")
    .action((opts: { id?: string; category?: string }, cmd: Command) => {
      const category = parseEnumValue(opts.category, STARTER_CATEGORIES, "starter category");
      const payload = ctx.withDb(cmd, (db) => {
        const tested = new Set(
          db.repos.posts
            .listPosts()
            .map((p) => p.starterId)
            .filter((id): id is string => id !== null),
        );
        const pool = category === undefined ? POST_STARTERS : getPostStartersByCategory(category);
        const picked =
          opts.id === undefined
            ? (pool.find((s) => !tested.has(s.id)) ?? pool[0])
            : pool.find((s) => s.id === opts.id);
        if (picked === undefined) {
          throw new Error(`Starter "${opts.id ?? ""}" not found.`);
        }
        return {
          starter: picked,
          topics: db.repos.profile.listTopicPillars({ activeOnly: true }),
          suggestedStories: db.repos.vault.listStories().slice(0, 3),
        };
      });
      ctx.emit(cmd, payload, `Starter [${payload.starter.id}]: "${payload.starter.text}"`);
    });
}

function evaluateHookOptions(
  lines: readonly string[],
  opts: { line2?: string; archetype?: string; values?: string; selected?: string },
) {
  const selectedSlot = parseOptionalNumber(opts.selected, "selected");
  const archetypeId = parseEnumValue(opts.archetype, HOOK_ARCHETYPE_IDS, "hook archetype");
  const firstLine = lines[0] ?? "";
  return {
    selectedSlot,
    archetypeId,
    evaluation: {
      archetypesCount: HOOK_ARCHETYPES.length,
      fiveLine: lines.length > 0 ? evaluateFiveLineHooks(lines, selectedSlot) : null,
      dishwasher: firstLine.length > 0 ? checkDishwasherClarity(firstLine) : null,
      payoff:
        firstLine.length > 0 && opts.line2 !== undefined
          ? checkHookPayoff(firstLine, opts.line2)
          : null,
      milestone: firstLine.length > 0 ? detectUnimpressedPersonMilestone(lines.join("\n")) : null,
      filledFrame:
        archetypeId === undefined ? null : fillHookFrame(archetypeId, parseCsvValues(opts.values)),
    },
  };
}

function registerHooksLab(hooksCmd: Command, ctx: CliContext): void {
  hooksCmd
    .command("lab [lines...]")
    .description("Evaluate 5 candidate first lines, 8 archetypes, Dishwasher Clarity & payoff")
    .option("--line2 <text>", "Second line to verify promise/payoff integrity")
    .option("--archetype <id>", "Hook archetype ID")
    .option("--values <csv>", "Comma-separated values for frame")
    .option("--selected <slot>", "Selected slot (1-5)", "4")
    .option("--post-id <id>", "Persist 5 candidate hooks to a post in SQLite")
    .action(
      (
        lines: string[],
        opts: {
          line2?: string;
          archetype?: string;
          values?: string;
          selected?: string;
          postId?: string;
        },
        cmd: Command,
      ) => {
        const { selectedSlot, archetypeId, evaluation } = evaluateHookOptions(lines, opts);
        const persisted =
          opts.postId === undefined || lines.length === 0
            ? null
            : ctx.withDb(cmd, (db) => {
                const slots: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
                return db.repos.posts.upsertHookCandidates(
                  opts.postId ?? "",
                  lines.slice(0, 5).map((text, idx) => ({
                    slot: slots[idx] ?? 5,
                    text,
                    archetype: archetypeId ?? null,
                    selected: selectedSlot === idx + 1,
                  })),
                );
              });
        ctx.emit(cmd, { evaluation, persisted }, `Hook Lab: ${String(lines.length)} line(s).`);
      },
    );
}

function registerHooksAttack(hooksCmd: Command, ctx: CliContext): void {
  hooksCmd
    .command("attack <firstLine...>")
    .description("Generate Ch 16 Prompt #3 ('Attacking your hook — be rude') + local checks")
    .action((parts: string[], _opts, cmd: Command) => {
      const firstLine = parts.join(" ").trim();
      const payload = ctx.withDb(cmd, (db) => ({
        firstLine,
        prompt: buildContextInjectedAiPrompt(db, "attacking_hook", { firstLine }),
        checks: {
          stranger: classifyStrangerPost(firstLine),
          dishwasher: checkDishwasherClarity(firstLine),
          aiSlop: detectAiSlop(firstLine),
        },
      }));
      ctx.emit(cmd, payload, payload.prompt.promptText);
    });
}

export function registerStudioHooksCommands(program: Command, ctx: CliContext): void {
  const startersCmd = program.command("starters").description("Ch 21 40 Post Starters");
  registerStartersList(startersCmd, ctx);
  registerStartersPick(startersCmd, ctx);

  const hooksCmd = program.command("hooks").description("Ch 8 5-Line Hook Lab & Attack");
  registerHooksLab(hooksCmd, ctx);
  registerHooksAttack(hooksCmd, ctx);
}
