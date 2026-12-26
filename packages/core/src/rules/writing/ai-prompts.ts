import { normalizeWhitespace } from "./shared.js";

export const HITL_RULE_TEXT = "No robot posts for me, and no robot replies for me.";

export type AiPromptId =
  | "finding_argument"
  | "finding_angle"
  | "attacking_hook"
  | "reading_numbers";

export interface AiPromptTemplate {
  readonly id: AiPromptId;
  readonly number: 1 | 2 | 3 | 4;
  readonly title: string;
  readonly verbatimPrompt: string;
}

export const AI_PROMPT_TEMPLATES: readonly AiPromptTemplate[] = [
  {
    id: "finding_argument",
    number: 1,
    title: "Finding the argument",
    verbatimPrompt:
      "Here are 20 popular posts in my topic and the replies under them. What do people keep fighting about? Give me five disagreements, with both sides in one sentence each.",
  },
  {
    id: "finding_angle",
    number: 2,
    title: "Finding your angle",
    verbatimPrompt:
      "Here's the transcript of my interview about my life, and here are the popular opinions in my topic. Where does my personal experience contradict what everyone is saying?",
  },
  {
    id: "attacking_hook",
    number: 3,
    title: "Attacking your hook",
    verbatimPrompt:
      "Here's my first line. Give me ten reasons a tired stranger would scroll past it. Be rude.",
  },
  {
    id: "reading_numbers",
    number: 4,
    title: "Reading your numbers",
    verbatimPrompt:
      "Here are my last 100 posts with views, bookmarks and follows. What do the top ten have in common that the bottom fifty don't? Tell me what you're unsure about.",
  },
];

export interface ReadingNumbersRow {
  readonly text: string;
  readonly views: number;
  readonly bookmarks: number;
  readonly follows: number;
}

export function getAiPromptTemplate(id: AiPromptId): AiPromptTemplate {
  const found = AI_PROMPT_TEMPLATES.find((template) => template.id === id);
  if (found !== undefined) {
    return found;
  }
  throw new Error(`Unknown AI prompt template: ${id}`);
}

export function buildFindingArgumentPrompt(popularPostsAndReplies: readonly string[]): string {
  const base = getAiPromptTemplate("finding_argument").verbatimPrompt;
  const cleaned = popularPostsAndReplies
    .map((item) => normalizeWhitespace(item))
    .filter((item) => item.length > 0);
  if (cleaned.length === 0) {
    return base;
  }
  const numbered = cleaned.map((item, index) => `${String(index + 1)}. ${item}`).join("\n");
  return `${base}\n\nPosts & replies:\n${numbered}`;
}

export function buildFindingAnglePrompt(
  interviewTranscript: string,
  popularOpinions: readonly string[],
): string {
  const base = getAiPromptTemplate("finding_angle").verbatimPrompt;
  const transcript = interviewTranscript.trim();
  const opinions = popularOpinions
    .map((item) => normalizeWhitespace(item))
    .filter((item) => item.length > 0);
  const sections: string[] = [base];
  if (transcript.length > 0) {
    sections.push(`Life interview transcript:\n${transcript}`);
  }
  if (opinions.length > 0) {
    sections.push(`Popular opinions in my topic:\n${opinions.map((op) => `- ${op}`).join("\n")}`);
  }
  return sections.join("\n\n");
}

export function buildAttackingHookPrompt(firstLine: string): string {
  const base = getAiPromptTemplate("attacking_hook").verbatimPrompt;
  const line = normalizeWhitespace(firstLine);
  if (line.length === 0) {
    return base;
  }
  return `${base}\n\nFirst line:\n${line}`;
}

export function buildReadingNumbersPrompt(posts: readonly ReadingNumbersRow[]): string {
  const base = getAiPromptTemplate("reading_numbers").verbatimPrompt;
  if (posts.length === 0) {
    return base;
  }
  const rows = posts
    .map(
      (post, index) =>
        `${String(index + 1)}. [views=${String(post.views)}, bookmarks=${String(post.bookmarks)}, follows=${String(post.follows)}] ${normalizeWhitespace(post.text)}`,
    )
    .join("\n");
  return `${base}\n\nPosts data:\n${rows}`;
}
