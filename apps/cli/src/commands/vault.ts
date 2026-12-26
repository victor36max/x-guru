import { TOPIC_PILLAR_CATEGORIES, validateFourLineIntro } from "@x-guru/core";
import {
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  LIFE_INTERVIEW_VERBATIM_PROMPT,
  buildLifeInterviewPrompt,
} from "@x-guru/core/ai";
import type { TopicPillarInput, XguruDatabaseHandle } from "@x-guru/core/db";
import type { Command } from "commander";
import {
  type CliContext,
  parseCsvValues,
  parseEnumValue,
  parseOptionalNumber,
} from "../context.js";

interface InterviewCliOpts {
  start?: string;
  question?: string;
  language: string;
  session?: string;
  answer?: string;
  sharpened?: string;
  complete?: string;
}

function runInterviewAction(db: XguruDatabaseHandle, opts: InterviewCliOpts) {
  const questionNum = parseOptionalNumber(opts.question, "question") ?? 1;
  if (opts.complete !== undefined) {
    return { action: "completed", session: db.repos.vault.completeInterviewSession(opts.complete) };
  }
  if (opts.start !== undefined) {
    const session = db.repos.vault.createInterviewSession({
      title: opts.start,
      sourceLanguage: opts.language,
      starterQuestionIndex: questionNum,
    });
    const prompt = buildLifeInterviewPrompt({
      topicPillars: db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label),
      existingStoryTitles: db.repos.vault.listStories().map((s) => s.title),
      starterQuestionIndex: questionNum,
      sourceLanguage: opts.language,
    });
    return { action: "started", session, prompt };
  }
  if (opts.session !== undefined && opts.answer !== undefined) {
    const session = db.repos.vault.appendInterviewTurn(opts.session, {
      role: "creator",
      rawText: opts.answer,
      sharpenedEnglish: opts.sharpened,
      languageHint: opts.language,
    });
    return { action: "turn_added", session };
  }
  return {
    action: "overview",
    verbatimPrompt: LIFE_INTERVIEW_VERBATIM_PROMPT,
    starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
    sessions: db.repos.vault.listInterviewSessions(),
  };
}

function registerInterview(program: Command, ctx: CliContext): void {
  program
    .command("interview")
    .description("Text-based Life Interviewer (Ch 6; zero audio/voice)")
    .option("--start <title>", "Start a new text Life Interview session")
    .option("--question <1..10>", "Starter question number (1-10)")
    .option("--language <lang>", "Brain-dump source language hint", "en")
    .option("--session <id>", "Interview session ID")
    .option("--answer <text>", "Creator text/bilingual brain-dump answer")
    .option("--sharpened <text>", "Sharpened plain-English version")
    .option("--complete <id>", "Mark interview session completed")
    .action((opts: InterviewCliOpts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => runInterviewAction(db, opts));
      ctx.emit(cmd, payload, `Life Interview [${payload.action}] ready (text/bilingual only).`);
    });
}

function registerStories(program: Command, ctx: CliContext): void {
  const storiesCmd = program.command("stories").description("Personal Story Bank (Ch 6)");
  storiesCmd
    .command("add")
    .description("Add an atomic story card to Personal Story Bank")
    .requiredOption("--title <title>", "Short story title")
    .requiredOption("--raw <note>", "Raw rough/bilingual note")
    .requiredOption("--detail <detail>", "Concrete sharp detail")
    .requiredOption("--only-i-know <fact>", "Fact only the creator knows")
    .option("--topic-id <id>", "Topic pillar ID")
    .option("--session-id <id>", "Interview session ID")
    .action(
      (
        opts: {
          title: string;
          raw: string;
          detail: string;
          onlyIKnow: string;
          topicId?: string;
          sessionId?: string;
        },
        cmd: Command,
      ) => {
        const story = ctx.withDb(cmd, (db) =>
          db.repos.vault.createStory({
            title: opts.title,
            rawNote: opts.raw,
            sharpDetail: opts.detail,
            onlyIKnowFact: opts.onlyIKnow,
            topicPillarId: opts.topicId ?? null,
            interviewSessionId: opts.sessionId ?? null,
          }),
        );
        ctx.emit(cmd, { story }, `Saved story "${story.title}" (${story.id}).`);
      },
    );

  storiesCmd
    .command("list")
    .description("List Personal Story Bank cards")
    .option("--topic-id <id>", "Filter by topic pillar ID")
    .action((opts: { topicId?: string }, cmd: Command) => {
      const stories = ctx.withDb(cmd, (db) =>
        db.repos.vault.listStories({ topicPillarId: opts.topicId }),
      );
      ctx.emit(cmd, { stories }, `Story Bank: ${String(stories.length)} card(s).`);
    });
}

function registerTopics(program: Command, ctx: CliContext): void {
  program
    .command("topics")
    .description("Strict 3-Topic Pillar Lock (Ch 6)")
    .command("set <topics...>")
    .description("Set 1..3 locked topic pillars")
    .option("--categories <csv>", "Comma-separated categories (money|love|arguing|custom)")
    .action((topics: string[], opts: { categories?: string }, cmd: Command) => {
      if (topics.length === 0 || topics.length > 3) {
        throw new RangeError("Strict 3-Topic Pillar Lock accepts between 1 and 3 topics.");
      }
      const cats = parseCsvValues(opts.categories);
      const slots: readonly (1 | 2 | 3)[] = [1, 2, 3];
      const inputs: TopicPillarInput[] = topics.map((label, index) => ({
        slot: slots[index] ?? 3,
        label: label.trim(),
        category:
          parseEnumValue(cats[index], TOPIC_PILLAR_CATEGORIES, "topic category") ?? "custom",
      }));
      const saved = ctx.withDb(cmd, (db) => db.repos.profile.setTopicPillars(inputs));
      ctx.emit(cmd, { topics: saved }, `Locked ${String(saved.length)} topic pillar(s).`);
    });
}

interface IntroCreateOpts {
  line1: string;
  line2: string;
  line3: string;
  line4: string;
  duration: string;
  pin?: boolean;
}

function registerIntroCreate(introCmd: Command, ctx: CliContext): void {
  introCmd
    .command("create")
    .description("Create a versioned 4-line intro with slot & splinter validation")
    .requiredOption("--line1 <text>", "Line 1: concrete number fact")
    .requiredOption("--line2 <text>", "Line 2: two-word role")
    .requiredOption("--line3 <text>", "Line 3: what you are doing + splinter")
    .requiredOption("--line4 <text>", "Line 4: specific who you want to meet")
    .option("--duration <sec>", "Seconds spent writing", "300")
    .option("--pin", "Pin this intro version")
    .action((opts: IntroCreateOpts, cmd: Command) => {
      const validation = validateFourLineIntro({
        line1: opts.line1,
        line2: opts.line2,
        line3: opts.line3,
        line4: opts.line4,
      });
      const intro = ctx.withDb(cmd, (db) =>
        db.repos.vault.createIntroVersion({
          line1Number: opts.line1,
          line2Role: opts.line2,
          line3Splinter: opts.line3,
          line4Who: opts.line4,
          durationSec: parseOptionalNumber(opts.duration, "duration") ?? 300,
          isPinned: opts.pin === true,
        }),
      );
      ctx.emit(
        cmd,
        { intro, validation },
        `Saved 4-Line Intro v${String(intro.versionNumber)} (valid=${String(validation.valid)}).`,
      );
    });
}

function registerIntro(program: Command, ctx: CliContext): void {
  const introCmd = program.command("intro").description("4-Line Intro Studio (Ch 4)");
  registerIntroCreate(introCmd, ctx);
  introCmd
    .command("history")
    .description("Show versioned 4-line intro history and pinned shop window")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => ({
        pinned: db.repos.vault.getPinnedIntro() ?? null,
        versions: db.repos.vault.listIntroVersions(),
      }));
      ctx.emit(cmd, payload, `4-Line Intros: ${String(payload.versions.length)} version(s).`);
    });
}

export function registerVaultCommands(program: Command, ctx: CliContext): void {
  registerInterview(program, ctx);
  registerStories(program, ctx);
  registerTopics(program, ctx);
  registerIntro(program, ctx);
}
