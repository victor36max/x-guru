import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildContextInjectedAiPrompt, buildLifeInterviewPrompt } from "@x-guru/core/ai";
import { z } from "zod";
import type { McpContext } from "./context.js";

export const XGURU_MCP_PROMPT_NAMES = [
  "life-interview",
  "finding-argument",
  "finding-angle",
  "attacking-hook",
  "reading-numbers",
] as const;

function splitLines(raw: string | undefined): string[] {
  if (raw === undefined) {
    return [];
  }
  return raw
    .split(/\r?\n/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function asPromptMessage(systemPrompt: string, body: string) {
  return {
    messages: [
      {
        role: "user" as const,
        content: { type: "text" as const, text: `${systemPrompt}\n\n${body}` },
      },
    ],
  };
}

function registerInterviewAndArgumentPrompts(server: McpServer, ctx: McpContext): void {
  server.registerPrompt(
    "life-interview",
    {
      title: "Ch 6 Text Life Interviewer",
      description:
        "Verbatim anti-sycophancy text Life Interview prompt with creator's locked 3 pillars.",
      argsSchema: {
        starterQuestionIndex: z.string().optional(),
        sourceLanguage: z.string().optional(),
      },
    },
    (args) =>
      ctx.withDb((db) => {
        const parsedIdx = Number(args.starterQuestionIndex ?? "1");
        const pack = buildLifeInterviewPrompt({
          topicPillars: db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label),
          existingStoryTitles: db.repos.vault.listStories().map((s) => s.title),
          starterQuestionIndex: Number.isFinite(parsedIdx) ? parsedIdx : 1,
          sourceLanguage: args.sourceLanguage,
        });
        return asPromptMessage(pack.systemPrompt, pack.userPrompt);
      }),
  );

  server.registerPrompt(
    "finding-argument",
    {
      title: "Ch 16 Prompt #1 — Finding the argument",
      description:
        "Verbatim Ch 16 Prompt #1 finding 5 disagreements across popular posts & replies.",
      argsSchema: { postsText: z.string().optional() },
    },
    (args) =>
      ctx.withDb((db) => {
        const pack = buildContextInjectedAiPrompt(db, "finding_argument", {
          popularPostsAndReplies: splitLines(args.postsText),
        });
        return asPromptMessage(pack.systemPrompt, pack.promptText);
      }),
  );
}

function registerAngleAndHookPrompts(server: McpServer, ctx: McpContext): void {
  server.registerPrompt(
    "finding-angle",
    {
      title: "Ch 16 Prompt #2 — Finding your angle",
      description:
        "Verbatim Ch 16 Prompt #2 contrasting SQLite interview/stories against popular opinions.",
      argsSchema: { opinionsText: z.string().optional() },
    },
    (args) =>
      ctx.withDb((db) => {
        const pack = buildContextInjectedAiPrompt(db, "finding_angle", {
          popularOpinions: splitLines(args.opinionsText),
        });
        return asPromptMessage(pack.systemPrompt, pack.promptText);
      }),
  );

  server.registerPrompt(
    "attacking-hook",
    {
      title: "Ch 16 Prompt #3 — Attacking your hook",
      description:
        "Verbatim Ch 16 Prompt #3 giving 10 rude reasons a tired stranger would scroll past.",
      argsSchema: { firstLine: z.string() },
    },
    (args) =>
      ctx.withDb((db) => {
        const pack = buildContextInjectedAiPrompt(db, "attacking_hook", {
          firstLine: args.firstLine,
        });
        return asPromptMessage(pack.systemPrompt, pack.promptText);
      }),
  );
}

function registerNumbersPrompt(server: McpServer, ctx: McpContext): void {
  server.registerPrompt(
    "reading-numbers",
    {
      title: "Ch 16 Prompt #4 — Reading your numbers",
      description: "Verbatim Ch 16 Prompt #4 loading your last 100 published SQLite posts.",
      argsSchema: { maxPosts: z.string().optional() },
    },
    (args) =>
      ctx.withDb((db) => {
        const parsedMax = Number(args.maxPosts ?? "100");
        const pack = buildContextInjectedAiPrompt(db, "reading_numbers", {
          maxPosts: Number.isFinite(parsedMax) ? parsedMax : 100,
        });
        return asPromptMessage(pack.systemPrompt, pack.promptText);
      }),
  );
}

export function registerXguruPrompts(server: McpServer, ctx: McpContext): void {
  registerInterviewAndArgumentPrompts(server, ctx);
  registerAngleAndHookPrompts(server, ctx);
  registerNumbersPrompt(server, ctx);
}
