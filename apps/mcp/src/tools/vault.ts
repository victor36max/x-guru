import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TOPIC_PILLAR_CATEGORIES, validateFourLineIntro } from "@x-guru/core";
import {
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  LIFE_INTERVIEW_VERBATIM_PROMPT,
  buildLifeInterviewPrompt,
} from "@x-guru/core/ai";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

interface InterviewArgs {
  action: "overview" | "start" | "append_turn" | "complete";
  title?: string;
  sourceLanguage?: string;
  starterQuestionIndex?: number;
  sessionId?: string;
  role?: "interviewer" | "creator";
  rawText?: string;
  sharpenedEnglish?: string;
}

interface IntroArgs {
  action: "history" | "create";
  line1Number?: string;
  line2Role?: string;
  line3Splinter?: string;
  line4Who?: string;
  durationSec?: number;
  isPinned?: boolean;
}

function handleInterviewAction(db: XguruDatabaseHandle, args: InterviewArgs) {
  if (args.action === "start") {
    const session = db.repos.vault.createInterviewSession({
      title: args.title?.trim() ?? "Life Interview",
      sourceLanguage: args.sourceLanguage ?? "en",
      starterQuestionIndex: args.starterQuestionIndex ?? 1,
    });
    const prompt = buildLifeInterviewPrompt({
      topicPillars: db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label),
      existingStoryTitles: db.repos.vault.listStories().map((s) => s.title),
      starterQuestionIndex: args.starterQuestionIndex ?? 1,
      sourceLanguage: args.sourceLanguage,
    });
    return { session, prompt };
  }
  if (args.action === "append_turn") {
    if (args.sessionId === undefined || args.rawText === undefined) {
      throw new Error("append_turn requires sessionId and rawText.");
    }
    return {
      session: db.repos.vault.appendInterviewTurn(args.sessionId, {
        role: args.role ?? "creator",
        rawText: args.rawText,
        sharpenedEnglish: args.sharpenedEnglish,
        languageHint: args.sourceLanguage,
      }),
    };
  }
  if (args.action === "complete") {
    if (args.sessionId === undefined) {
      throw new Error("complete requires sessionId.");
    }
    return { session: db.repos.vault.completeInterviewSession(args.sessionId) };
  }
  return {
    verbatimPrompt: LIFE_INTERVIEW_VERBATIM_PROMPT,
    starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
    sessions: db.repos.vault.listInterviewSessions(),
  };
}

function handleIntroAction(db: XguruDatabaseHandle, args: IntroArgs) {
  if (args.action === "create") {
    if (
      args.line1Number === undefined ||
      args.line2Role === undefined ||
      args.line3Splinter === undefined ||
      args.line4Who === undefined
    ) {
      throw new Error("create requires line1Number, line2Role, line3Splinter, and line4Who.");
    }
    const validation = validateFourLineIntro({
      line1: args.line1Number,
      line2: args.line2Role,
      line3: args.line3Splinter,
      line4: args.line4Who,
    });
    const intro = db.repos.vault.createIntroVersion({
      line1Number: args.line1Number,
      line2Role: args.line2Role,
      line3Splinter: args.line3Splinter,
      line4Who: args.line4Who,
      durationSec: args.durationSec ?? 300,
      isPinned: args.isPinned === true,
    });
    return { intro, validation };
  }
  return {
    pinned: db.repos.vault.getPinnedIntro() ?? null,
    versions: db.repos.vault.listIntroVersions(),
  };
}

function registerInterviewTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_interview",
    {
      description:
        "Text-based Ch 6 Life Interviewer (rough/bilingual brain-dumps; zero audio/voice).",
      inputSchema: {
        action: z.enum(["overview", "start", "append_turn", "complete"]).default("overview"),
        title: z.string().optional(),
        sourceLanguage: z.string().optional(),
        starterQuestionIndex: z.number().int().min(1).max(10).optional(),
        sessionId: z.string().optional(),
        role: z.enum(["interviewer", "creator"]).optional(),
        rawText: z.string().optional(),
        sharpenedEnglish: z.string().optional(),
      },
    },
    (args) => runSafeTool(() => ctx.withDb((db) => handleInterviewAction(db, args))),
  );
}

function registerStoriesTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_stories",
    {
      description: "Add or list atomic Personal Story Bank cards in SQLite.",
      inputSchema: {
        action: z.enum(["list", "add"]).default("list"),
        topicPillarId: z.string().optional(),
        interviewSessionId: z.string().optional(),
        title: z.string().optional(),
        rawNote: z.string().optional(),
        sharpDetail: z.string().optional(),
        onlyIKnowFact: z.string().optional(),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          if (args.action === "add") {
            if (
              args.title === undefined ||
              args.rawNote === undefined ||
              args.sharpDetail === undefined ||
              args.onlyIKnowFact === undefined
            ) {
              throw new Error("add requires title, rawNote, sharpDetail, and onlyIKnowFact.");
            }
            return {
              story: db.repos.vault.createStory({
                title: args.title,
                rawNote: args.rawNote,
                sharpDetail: args.sharpDetail,
                onlyIKnowFact: args.onlyIKnowFact,
                topicPillarId: args.topicPillarId ?? null,
                interviewSessionId: args.interviewSessionId ?? null,
              }),
            };
          }
          return { stories: db.repos.vault.listStories({ topicPillarId: args.topicPillarId }) };
        }),
      ),
  );
}

function registerTopicsAndIntroTools(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_topics_set",
    {
      description: "Lock 1..3 active topic pillars in SQLite (Ch 6 Strict 3-Topic Pillar Lock).",
      inputSchema: {
        topics: z
          .array(
            z.object({
              slot: z.union([z.literal(1), z.literal(2), z.literal(3)]),
              label: z.string().min(1),
              category: z.enum(TOPIC_PILLAR_CATEGORIES).default("custom"),
            }),
          )
          .min(1)
          .max(3),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => ({ topics: db.repos.profile.setTopicPillars(args.topics) })),
      ),
  );

  server.registerTool(
    "xguru_intro",
    {
      description:
        "Create (with Ch 4 4-line + Splinter validator) or list versioned 4-line intros.",
      inputSchema: {
        action: z.enum(["history", "create"]).default("history"),
        line1Number: z.string().optional(),
        line2Role: z.string().optional(),
        line3Splinter: z.string().optional(),
        line4Who: z.string().optional(),
        durationSec: z.number().int().min(0).optional(),
        isPinned: z.boolean().optional(),
      },
    },
    (args) => runSafeTool(() => ctx.withDb((db) => handleIntroAction(db, args))),
  );
}

export function registerVaultTools(server: McpServer, ctx: McpContext): void {
  registerInterviewTool(server, ctx);
  registerStoriesTool(server, ctx);
  registerTopicsAndIntroTools(server, ctx);
}
