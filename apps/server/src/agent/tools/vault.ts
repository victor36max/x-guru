import { arr, bool, int, lit, obj, oneOf, opt, str, union } from "@earendil-works/pi-schema";
import { TOPIC_PILLAR_CATEGORIES, validateFourLineIntro } from "@x-guru/core";
import {
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  LIFE_INTERVIEW_VERBATIM_PROMPT,
  buildLifeInterviewPrompt,
} from "@x-guru/core/ai";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import type { ServerContext } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

interface InterviewArgs {
  readonly action?: "overview" | "start" | "append_turn" | "complete";
  readonly title?: string;
  readonly sourceLanguage?: string;
  readonly starterQuestionIndex?: number;
  readonly sessionId?: string;
  readonly role?: "interviewer" | "creator";
  readonly rawText?: string;
  readonly sharpenedEnglish?: string;
}

interface IntroArgs {
  readonly action?: "history" | "create";
  readonly line1Number?: string;
  readonly line2Role?: string;
  readonly line3Splinter?: string;
  readonly line4Who?: string;
  readonly durationSec?: number;
  readonly isPinned?: boolean;
}

function handleInterviewAction(db: XguruDatabaseHandle, args: InterviewArgs) {
  const action = args.action ?? "overview";
  if (action === "start") {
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
    return { session, prompt, mutatedId: session.id };
  }
  if (action === "append_turn") {
    if (args.sessionId === undefined || args.rawText === undefined) {
      throw new Error("append_turn requires sessionId and rawText.");
    }
    const session = db.repos.vault.appendInterviewTurn(args.sessionId, {
      role: args.role ?? "creator",
      rawText: args.rawText,
      sharpenedEnglish: args.sharpenedEnglish,
      languageHint: args.sourceLanguage,
    });
    return { session, mutatedId: session.id };
  }
  if (action === "complete") {
    if (args.sessionId === undefined) {
      throw new Error("complete requires sessionId.");
    }
    const session = db.repos.vault.completeInterviewSession(args.sessionId);
    return { session, mutatedId: session.id };
  }
  return {
    verbatimPrompt: LIFE_INTERVIEW_VERBATIM_PROMPT,
    starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
    sessions: db.repos.vault.listInterviewSessions(),
    mutatedId: undefined,
  };
}

function handleIntroAction(db: XguruDatabaseHandle, args: IntroArgs) {
  const action = args.action ?? "history";
  if (action === "create") {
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
    return { intro, validation, mutatedId: intro.id };
  }
  return {
    pinned: db.repos.vault.getPinnedIntro() ?? null,
    versions: db.repos.vault.listIntroVersions(),
    mutatedId: undefined,
  };
}

function makeInterviewTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_interview",
    label: "Life Interviewer",
    description:
      "Text-based Ch 6 Life Interviewer (rough/bilingual brain-dumps; zero audio/voice).",
    parameters: obj({
      action: opt(oneOf(["overview", "start", "append_turn", "complete"] as const)),
      title: opt(str()),
      sourceLanguage: opt(str()),
      starterQuestionIndex: opt(int({ minimum: 1, maximum: 10 })),
      sessionId: opt(str()),
      role: opt(oneOf(["interviewer", "creator"] as const)),
      rawText: opt(str()),
      sharpenedEnglish: opt(str()),
    }),
    run: (args) => {
      const { mutatedId, ...result } = handleInterviewAction(ctx.getDb(), args);
      if (mutatedId !== undefined) {
        ctx.emitMutation("interview_sessions", args.action ?? "update", mutatedId);
      }
      return result;
    },
  });
}

function makeStoriesTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_stories",
    label: "Personal Story Bank",
    description: "Add or list atomic Personal Story Bank cards in SQLite.",
    parameters: obj({
      action: opt(oneOf(["list", "add"] as const)),
      topicPillarId: opt(str()),
      interviewSessionId: opt(str()),
      title: opt(str()),
      rawNote: opt(str()),
      sharpDetail: opt(str()),
      onlyIKnowFact: opt(str()),
    }),
    run: (args) => {
      const db = ctx.getDb();
      if ((args.action ?? "list") === "add") {
        if (
          args.title === undefined ||
          args.rawNote === undefined ||
          args.sharpDetail === undefined ||
          args.onlyIKnowFact === undefined
        ) {
          throw new Error("add requires title, rawNote, sharpDetail, and onlyIKnowFact.");
        }
        const story = db.repos.vault.createStory({
          title: args.title,
          rawNote: args.rawNote,
          sharpDetail: args.sharpDetail,
          onlyIKnowFact: args.onlyIKnowFact,
          topicPillarId: args.topicPillarId ?? null,
          interviewSessionId: args.interviewSessionId ?? null,
        });
        ctx.emitMutation("story_bank", "create", story.id);
        return { story };
      }
      return { stories: db.repos.vault.listStories({ topicPillarId: args.topicPillarId }) };
    },
  });
}

function makeTopicsTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_topics_set",
    label: "Lock 3 Topic Pillars",
    description: "Lock 1..3 active topic pillars in SQLite (Ch 6 Strict 3-Topic Pillar Lock).",
    parameters: obj({
      topics: arr(
        obj({
          slot: union([lit(1), lit(2), lit(3)]),
          label: str({ minLength: 1 }),
          category: opt(oneOf(TOPIC_PILLAR_CATEGORIES)),
        }),
        { minItems: 1, maxItems: 3 },
      ),
    }),
    run: (args) => {
      const topics = ctx.getDb().repos.profile.setTopicPillars(
        args.topics.map((t) => ({
          slot: t.slot,
          label: t.label,
          category: t.category ?? "custom",
        })),
      );
      ctx.emitMutation("topic_pillars", "set");
      return { topics };
    },
  });
}

function makeIntroTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_intro",
    label: "4-Line Intro Studio",
    description: "Create (with Ch 4 4-line + Splinter validator) or list versioned 4-line intros.",
    parameters: obj({
      action: opt(oneOf(["history", "create"] as const)),
      line1Number: opt(str()),
      line2Role: opt(str()),
      line3Splinter: opt(str()),
      line4Who: opt(str()),
      durationSec: opt(int({ minimum: 0 })),
      isPinned: opt(bool()),
    }),
    run: (args) => {
      const { mutatedId, ...result } = handleIntroAction(ctx.getDb(), args);
      if (mutatedId !== undefined) {
        ctx.emitMutation("intro_versions", "create", mutatedId);
      }
      return result;
    },
  });
}

export function createVaultTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  return [makeInterviewTool(ctx), makeStoriesTool(ctx), makeTopicsTool(ctx), makeIntroTool(ctx)];
}
