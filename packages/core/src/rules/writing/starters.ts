export type PostStarterCategory =
  | "from_your_life"
  | "from_your_work"
  | "about_them"
  | "to_start_an_argument";

export interface PostStarter {
  readonly id: string;
  readonly number: number;
  readonly category: PostStarterCategory;
  readonly categoryLabel: string;
  readonly text: string;
  readonly blankCount: number;
}

export interface StarterProgressSummary {
  readonly testedCount: number;
  readonly total: 40;
  readonly remainingCount: number;
  readonly completionRatio: number;
  readonly calibrationNote: string;
}

export const STARTERS_CALIBRATION_NOTE =
  "Thirty of them will do nothing. You know the math by now.";

const CATEGORY_LABELS: Readonly<Record<PostStarterCategory, string>> = {
  from_your_life: "From your life",
  from_your_work: "From your work",
  about_them: "About them",
  to_start_an_argument: "To start an argument",
};

const BLANK_GLOBAL_RE = /___/gu;

function createCategoryStarters(
  category: PostStarterCategory,
  prefix: string,
  startNumber: number,
  texts: readonly string[],
): PostStarter[] {
  return texts.map((text, index) => ({
    id: `${prefix}-${String(index + 1).padStart(2, "0")}`,
    number: startNumber + index,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    text,
    blankCount: (text.match(BLANK_GLOBAL_RE) ?? []).length,
  }));
}

const FROM_YOUR_LIFE_TEXTS: readonly string[] = [
  "The most expensive thing I ever learned for free:",
  "My ___ said something yesterday that I can't stop thinking about.",
  "I was wrong about ___ for ten years.",
  "Nobody warned me that ___.",
  "What I spend on ___ every month, and what I'd cut first.",
  "I quit ___. Here's what happened in the first 30 days.",
  "Things I learned after ___ years of ___.",
  "A small decision that changed more than the big ones:",
  "The rule in our house that shocks guests:",
  "I tried ___ so you don't have to.",
];

const FROM_YOUR_WORK_TEXTS: readonly string[] = [
  "How to spot a bad ___ in ten seconds:",
  "What a ___ never tells clients:",
  "The question I ask in every interview:",
  "I've seen ___ of these. The good ones all have this:",
  "Stop paying for ___ . Do this instead.",
  "The job looks like ___ . It's really ___ .",
  "The mistake that cost us ___ :",
  "If I had to start in ___ again tomorrow:",
  "The tool I'd save from a fire:",
  "What ___ looks like from the inside:",
];

const ABOUT_THEM_TEXTS: readonly string[] = [
  "How ___ is your ___ ?",
  "Tell me your age and what you did last night at 9 pm.",
  "You're getting old if ___ .",
  "The most overrated ___ , ranked.",
  "The most underrated ___ , and nobody will agree.",
  "What your ___ says about you:",
  "How to be ___ like a pro:",
  "Which one are you?",
  "Your ___ is probably fine. Here's how to check.",
  "You have $___ and one weekend. What do you do?",
];

const TO_START_AN_ARGUMENT_TEXTS: readonly string[] = [
  "Unpopular opinion: ___ .",
  "___ is a hobby for people who ___ .",
  "We should all stop pretending that ___ .",
  "Everyone says ___ . My experience says the opposite.",
  "Would you let your ___ do ___ ?",
  "The worst advice that everyone repeats:",
  "Things that were normal in ___ and would get you arrested today:",
  "Choose one: ___ or ___ . You can't have both.",
  "It's fine to ___ . Really.",
  "Change my mind:",
];

export const POST_STARTERS: readonly PostStarter[] = [
  ...createCategoryStarters("from_your_life", "life", 1, FROM_YOUR_LIFE_TEXTS),
  ...createCategoryStarters("from_your_work", "work", 11, FROM_YOUR_WORK_TEXTS),
  ...createCategoryStarters("about_them", "them", 21, ABOUT_THEM_TEXTS),
  ...createCategoryStarters("to_start_an_argument", "arg", 31, TO_START_AN_ARGUMENT_TEXTS),
];

export function getPostStartersByCategory(category: PostStarterCategory): readonly PostStarter[] {
  return POST_STARTERS.filter((starter) => starter.category === category);
}

export function getPostStarterById(id: string): PostStarter | null {
  return POST_STARTERS.find((starter) => starter.id === id) ?? null;
}

export function fillPostStarter(id: string, values: readonly string[]): string {
  const starter = getPostStarterById(id);
  if (starter === null) {
    throw new Error(`Unknown post starter: ${id}`);
  }
  let filled = starter.text;
  for (const value of values) {
    const cleaned = value.trim();
    if (cleaned.length > 0 && filled.includes("___")) {
      filled = filled.replace("___", cleaned);
    }
  }
  return filled;
}

export function getStarterTestingProgress(testedIds: readonly string[]): StarterProgressSummary {
  const validIds = new Set(POST_STARTERS.map((starter) => starter.id));
  const uniqueTested = new Set<string>();
  for (const id of testedIds) {
    if (validIds.has(id)) {
      uniqueTested.add(id);
    }
  }
  const testedCount = uniqueTested.size;
  return {
    testedCount,
    total: 40,
    remainingCount: 40 - testedCount,
    completionRatio: testedCount / 40,
    calibrationNote: STARTERS_CALIBRATION_NOTE,
  };
}
