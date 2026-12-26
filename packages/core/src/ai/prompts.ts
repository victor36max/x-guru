import type { XguruDatabaseHandle } from "../db/client.js";
import {
  type AiPromptId,
  HITL_RULE_TEXT,
  buildAttackingHookPrompt,
  buildFindingAnglePrompt,
  buildFindingArgumentPrompt,
  buildReadingNumbersPrompt,
  getAiPromptTemplate,
} from "../rules/writing/ai-prompts.js";
import type { ContextInjectedPromptPack, LifeInterviewPromptPack } from "./types.js";

/**
 * Ch 6 verbatim anti-sycophancy Life Interview prompt.
 */
export const LIFE_INTERVIEW_VERBATIM_PROMPT =
  "Interview me. Ask one question at a time about my childhood, my jobs, my money mistakes, my family, what I believed at 20 and what I refuse to do now. When an answer sounds unusual, dig into it. Don't compliment me.";

/**
 * All 10 Ch 6 verbatim starter questions.
 */
export const LIFE_INTERVIEW_STARTER_QUESTIONS: readonly string[] = [
  "What did you pay too much for, and what did it teach you?",
  "What does everyone in your job know that nobody outside believes?",
  "What do you do differently from your parents, on purpose?",
  "What did you quit, and what happened the week after?",
  "What do people always ask you at dinner?",
  "Which rule do you break every week?",
  "What took you five years to understand and takes one minute to explain?",
  "When were you completely, publicly wrong?",
  "What do you own that's embarrassing and works perfectly?",
  "What would you tell yourself on the first day of this job, this marriage, this illness, this city?",
];

export interface LifeInterviewPromptInput {
  readonly topicPillars?: readonly string[];
  readonly existingStoryTitles?: readonly string[];
  readonly starterQuestionIndex?: number;
  readonly sourceLanguage?: string;
  readonly previousTurns?: readonly {
    readonly role: "interviewer" | "creator";
    readonly text: string;
  }[];
}

export function buildLifeInterviewPrompt(
  input: LifeInterviewPromptInput = {},
): LifeInterviewPromptPack {
  const starterIdx =
    input.starterQuestionIndex !== undefined &&
    input.starterQuestionIndex >= 1 &&
    input.starterQuestionIndex <= LIFE_INTERVIEW_STARTER_QUESTIONS.length
      ? input.starterQuestionIndex - 1
      : 0;
  const starterQuestion =
    LIFE_INTERVIEW_STARTER_QUESTIONS[starterIdx] ?? LIFE_INTERVIEW_STARTER_QUESTIONS[0] ?? "";
  const systemPrompt = [
    LIFE_INTERVIEW_VERBATIM_PROMPT,
    "",
    "Operating constraints:",
    `- ${HITL_RULE_TEXT}`,
    "- Text-only interview (supports rough notes or bilingual brain-dumps; never request voice/audio recordings).",
    "- Ask exactly ONE sharp follow-up question per turn. Never flatter or summarize politely.",
    "- Dig for concrete numbers, prices, years, and embarrassing/unusual specifics only this creator knows.",
  ].join("\n");

  const userLines: string[] = [];
  if (input.topicPillars !== undefined && input.topicPillars.length > 0) {
    userLines.push(`Creator's 3 locked topic pillars: ${input.topicPillars.join(", ")}`);
  }
  if (input.sourceLanguage !== undefined && input.sourceLanguage.trim().length > 0) {
    userLines.push(`Brain-dump language hint: ${input.sourceLanguage.trim()}`);
  }
  if (input.existingStoryTitles !== undefined && input.existingStoryTitles.length > 0) {
    userLines.push(
      `Already captured stories (do not repeat): ${input.existingStoryTitles.slice(0, 10).join("; ")}`,
    );
  }
  if (input.previousTurns !== undefined && input.previousTurns.length > 0) {
    const transcript = input.previousTurns
      .map((turn) => `${turn.role === "interviewer" ? "Interviewer" : "Creator"}: ${turn.text}`)
      .join("\n");
    userLines.push(`Transcript so far:\n${transcript}`);
  } else {
    userLines.push(`Start with question #${String(starterIdx + 1)}: ${starterQuestion}`);
  }
  return {
    verbatimPrompt: LIFE_INTERVIEW_VERBATIM_PROMPT,
    starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
    systemPrompt,
    userPrompt: userLines.join("\n\n"),
    hitlRule: HITL_RULE_TEXT,
  };
}

export interface ContextPromptBuildInput {
  readonly popularPostsAndReplies?: readonly string[];
  readonly popularOpinions?: readonly string[];
  readonly firstLine?: string;
  readonly interviewTranscriptOverride?: string;
  readonly maxPosts?: number;
}

function loadInterviewTranscript(handle: XguruDatabaseHandle, override?: string): string {
  const trimmed = override?.trim();
  if (trimmed !== undefined && trimmed.length > 0) {
    return trimmed;
  }
  const sessions = handle.repos.vault.listInterviewSessions();
  const stories = handle.repos.vault.listStories();
  const sessionLines = sessions.flatMap((session) =>
    session.turnsJson.map((turn) => `${turn.role}: ${turn.sharpenedEnglish ?? turn.rawText}`),
  );
  const storyLines = stories.map(
    (story) => `Story (${story.title}): ${story.sharpDetail} [Only I know: ${story.onlyIKnowFact}]`,
  );
  return [...sessionLines, ...storyLines].join("\n");
}

function resolvePromptBody(
  handle: XguruDatabaseHandle,
  promptId: AiPromptId,
  pillarsCount: number,
  input: ContextPromptBuildInput,
): { readonly promptText: string; readonly contextSummary: Record<string, number | string> } {
  switch (promptId) {
    case "finding_argument": {
      const items = input.popularPostsAndReplies ?? [];
      return {
        promptText: buildFindingArgumentPrompt(items),
        contextSummary: { postsProvided: items.length, topicPillars: pillarsCount },
      };
    }
    case "finding_angle": {
      const transcript = loadInterviewTranscript(handle, input.interviewTranscriptOverride);
      const opinions = input.popularOpinions ?? [];
      return {
        promptText: buildFindingAnglePrompt(transcript, opinions),
        contextSummary: { transcriptChars: transcript.length, opinionsProvided: opinions.length },
      };
    }
    case "attacking_hook": {
      const firstLine = input.firstLine ?? "";
      return {
        promptText: buildAttackingHookPrompt(firstLine),
        contextSummary: { firstLineChars: firstLine.trim().length },
      };
    }
    case "reading_numbers": {
      const maxPosts = Math.max(1, Math.min(200, input.maxPosts ?? 100));
      const published = handle.repos.posts
        .listPosts({ status: "published" })
        .slice(0, maxPosts)
        .map((post) => ({
          text: post.body,
          views: post.views,
          bookmarks: post.bookmarks,
          follows: post.followsAttributed,
        }));
      return {
        promptText: buildReadingNumbersPrompt(published),
        contextSummary: { postsLoadedFromDb: published.length },
      };
    }
  }
  return { promptText: "", contextSummary: {} };
}

/**
 * Builds context-injected prompts for Ch 16's 4 verbatim prompts directly from the user's SQLite data.
 */
export function buildContextInjectedAiPrompt(
  handle: XguruDatabaseHandle,
  promptId: AiPromptId,
  input: ContextPromptBuildInput = {},
): ContextInjectedPromptPack {
  const template = getAiPromptTemplate(promptId);
  const pillars = handle.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label);
  const systemPrompt = [
    `You are one of X-Guru's single-purpose research/analysis robots (${template.title}).`,
    `IRONCLAD RULE: ${HITL_RULE_TEXT}`,
    "Never write a final publishable post or reply on the creator's behalf. Output concrete analysis, objections, or angles only.",
    pillars.length > 0 ? `Creator's 3 locked topic pillars: ${pillars.join(", ")}.` : "",
  ]
    .filter((line) => line.length > 0)
    .join("\n");

  const { promptText, contextSummary } = resolvePromptBody(handle, promptId, pillars.length, input);
  return {
    kind: promptId,
    title: template.title,
    hitlRule: HITL_RULE_TEXT,
    systemPrompt,
    promptText,
    contextSummary,
  };
}
