import {
  type AiPromptId,
  type ChairPostKind,
  classifyStrangerPost,
  detectAiSlop,
  detectChairDirection,
  evaluateBookmarkableList,
  extractNumericClaims,
  lintFailureMuseum,
  splitExternalLinks,
} from "@x-guru/core";
import { buildContextInjectedAiPrompt, cleanRoughNoteToPlainEnglish } from "@x-guru/core/ai";
import type { Command } from "commander";
import {
  type CliContext,
  collectOptionValues,
  parseEnumValue,
  parseOptionalNumber,
  readFileOrInlineText,
} from "../context.js";

const CHAIR_KINDS: readonly ChairPostKind[] = [
  "original",
  "intro",
  "milestone",
  "quote",
  "v2",
  "self_quote",
  "lets_connect",
];

const PROMPT_MAP: Readonly<Record<string, AiPromptId>> = {
  "1": "finding_argument",
  "2": "finding_angle",
  "3": "attacking_hook",
  "4": "reading_numbers",
  finding_argument: "finding_argument",
  finding_angle: "finding_angle",
  attacking_hook: "attacking_hook",
  reading_numbers: "reading_numbers",
};

function registerChairAndPolish(program: Command, ctx: CliContext): void {
  program
    .command("rewrite")
    .description("Ch 7 Turn the Chair Around")
    .command("chair <text...>")
    .description("Check I/My vs You/Your framing")
    .option("--kind <kind>", "Post kind", "original")
    .action((parts: string[], opts: { kind: string }, cmd: Command) => {
      const postKind = parseEnumValue(opts.kind, CHAIR_KINDS, "post kind") ?? "original";
      const result = detectChairDirection(parts.join(" "), { postKind });
      ctx.emit(cmd, result, `Turn the Chair: needsTurn=${String(result.needsTurn)}`);
    });

  program
    .command("polish")
    .description("Ch 9 Bilingual -> Plain Human English")
    .command("human [text...]")
    .description("Clean bilingual or rough text notes into plain human English")
    .option("--file <path>", "Read raw rough/bilingual text from file")
    .option("--lang <lang>", "Source language hint", "mixed")
    .option("--keep-hashtags", "Keep hashtags instead of stripping")
    .action(
      (
        parts: string[],
        opts: { file?: string; lang: string; keepHashtags?: boolean },
        cmd: Command,
      ) => {
        const rawText = readFileOrInlineText(parts.join(" "), opts.file);
        const result = cleanRoughNoteToPlainEnglish(rawText, {
          sourceLanguage: opts.lang,
          stripHashtags: opts.keepHashtags !== true,
        });
        ctx.emit(cmd, result, result.cleanedText);
      },
    );
}

function registerListAndLinks(program: Command, ctx: CliContext): void {
  program
    .command("list")
    .description("Ch 9 Bookmarkable List 10-rule checker")
    .command("check [text...]")
    .description("Validate a post against all 10 Ch 9 Bookmarkable List rules")
    .option("--file <path>", "Read list draft from file")
    .option("--omission <text>", "Deliberate omission note for V2")
    .action((parts: string[], opts: { file?: string; omission?: string }, cmd: Command) => {
      const body = readFileOrInlineText(parts.join(" "), opts.file);
      const result = evaluateBookmarkableList({ body, deliberateOmission: opts.omission });
      ctx.emit(cmd, result, `List Check: ${String(result.score)}/${String(result.total)}`);
    });

  program
    .command("links")
    .description("Ch 24 External Link-to-Reply Splitter")
    .command("split <text...>")
    .description("Strip external URLs from main post into Reply #1")
    .action((parts: string[], _opts, cmd: Command) => {
      const result = splitExternalLinks(parts.join(" "));
      ctx.emit(
        cmd,
        result,
        result.hasLinks ? `${result.mainPost}\n\nReply #1: ${result.replyText ?? ""}` : "Clean.",
      );
    });
}

function registerPromptAndQa(program: Command, ctx: CliContext): void {
  program
    .command("prompt <id>")
    .description("Build Ch 16 context-injected verbatim AI prompt (1..4 or prompt ID)")
    .option("--first-line <text>", "First line for prompt #3")
    .option("--post <text>", "Popular post/reply for prompt #1", collectOptionValues, [])
    .option("--opinion <text>", "Popular opinion for prompt #2", collectOptionValues, [])
    .option("--max-posts <n>", "Max DB posts for prompt #4", "100")
    .action(
      (
        idRaw: string,
        opts: { firstLine?: string; post: string[]; opinion: string[]; maxPosts: string },
        cmd: Command,
      ) => {
        const promptId = PROMPT_MAP[idRaw.trim()];
        if (promptId === undefined) {
          throw new Error(`Unknown prompt "${idRaw}". Use 1..4.`);
        }
        const pack = ctx.withDb(cmd, (db) =>
          buildContextInjectedAiPrompt(db, promptId, {
            firstLine: opts.firstLine,
            popularPostsAndReplies: opts.post,
            popularOpinions: opts.opinion,
            maxPosts: parseOptionalNumber(opts.maxPosts, "max-posts"),
          }),
        );
        ctx.emit(cmd, pack, `${pack.title}\n---\n${pack.promptText}`);
      },
    );

  program
    .command("qa")
    .description("Ch 16 Pre-Publish Numeric & Fact QA")
    .command("numbers [text...]")
    .description("Extract every number, percent, currency, multiplier, and date")
    .option("--file <path>", "Read text from file")
    .action((parts: string[], opts: { file?: string }, cmd: Command) => {
      const report = extractNumericClaims(readFileOrInlineText(parts.join(" "), opts.file));
      ctx.emit(cmd, report, `Numeric QA: ${String(report.claims.length)} claim(s).`);
    });
}

function registerLint(program: Command, ctx: CliContext): void {
  program
    .command("lint [input...]")
    .description("Run full Studio lint (or `lint antipatterns` for Ch 18 Failure Museum)")
    .option("--file <path>", "Read draft from file")
    .option("--parent <text>", "Parent post text for echo-slop check")
    .option("--followers <n>", "Follower count override")
    .option("--antipatterns", "Return only Ch 18 7-Item Failure Museum anti-patterns")
    .action(
      (
        parts: string[],
        opts: { file?: string; parent?: string; followers?: string; antipatterns?: boolean },
        cmd: Command,
      ) => {
        const isAnti = parts[0] === "antipatterns" && (parts.length > 1 || opts.file !== undefined);
        const text = readFileOrInlineText((isAnti ? parts.slice(1) : parts).join(" "), opts.file);
        const followerOverride = parseOptionalNumber(opts.followers, "followers");
        const payload = ctx.withDb(cmd, (db) => {
          const followers = followerOverride ?? db.repos.profile.getOrCreateProfile().followerCount;
          const failureMuseum = lintFailureMuseum({ text, followerCount: followers });
          if (opts.antipatterns === true || isAnti) {
            return { failureMuseum };
          }
          return {
            stranger: classifyStrangerPost(text),
            chair: detectChairDirection(text),
            aiSlop: detectAiSlop(text, { parentPostText: opts.parent }),
            failureMuseum,
            numericQa: extractNumericClaims(text),
            links: splitExternalLinks(text),
            listCheck: evaluateBookmarkableList({ body: text }),
          };
        });
        ctx.emit(cmd, payload, `Lint findings: ${String(payload.failureMuseum.findings.length)}`);
      },
    );
}

export function registerStudioLintCommands(program: Command, ctx: CliContext): void {
  registerChairAndPolish(program, ctx);
  registerListAndLinks(program, ctx);
  registerPromptAndQa(program, ctx);
  registerLint(program, ctx);
}
