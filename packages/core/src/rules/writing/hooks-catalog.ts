import { normalizeWhitespace } from "./shared.js";

export type HookArchetypeId =
  | "uncomfortable_number"
  | "confession"
  | "mirror_question"
  | "unfair_ranking"
  | "wrong_instruction"
  | "serious_silly_voice"
  | "little_scene"
  | "ready_made_result";

export interface HookArchetype {
  readonly id: HookArchetypeId;
  readonly number: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly name: string;
  readonly description: string;
  readonly example: string;
  readonly exampleViews: string | null;
  readonly frame: string;
  readonly blankCount: number;
}

export const HOOK_ARCHETYPES: readonly HookArchetype[] = [
  {
    id: "uncomfortable_number",
    number: 1,
    name: "The uncomfortable number",
    description: "A figure that doesn't fit with the next one.",
    example: "It took me 13 years to get 100 followers and 1 day to get 44,000",
    exampleViews: null,
    frame: "It took me ___ to ___ and ___ to ___.",
    blankCount: 4,
  },
  {
    id: "confession",
    number: 2,
    name: "The confession",
    description: "You did something dumb and you're going to say what it cost.",
    example: "Things I learned after 4 kids and lots of shitty baby products and advice",
    exampleViews: "801K",
    frame: "Things I learned after ___ and a lot of ___, and what I'd do now.",
    blankCount: 2,
  },
  {
    id: "mirror_question",
    number: 3,
    name: "The question with a mirror in it",
    description: "They have to look at themselves to answer.",
    example: "How cooked is your wife",
    exampleViews: "2.8M",
    frame: "How ___ is your ___?",
    blankCount: 2,
  },
  {
    id: "unfair_ranking",
    number: 4,
    name: "The unfair ranking",
    description: "Somebody's favorite thing is about to be insulted.",
    example: "The most overrated cars",
    exampleViews: "2.5M",
    frame: "The most overrated ___ , ranked.",
    blankCount: 1,
  },
  {
    id: "wrong_instruction",
    number: 5,
    name: "The wrong instruction",
    description: "It sounds like bad advice until you read the next line.",
    example: "Don't buy a baby crib",
    exampleViews: "1.15M",
    frame: "Stop ___ . Do ___ instead.",
    blankCount: 2,
  },
  {
    id: "serious_silly_voice",
    number: 6,
    name: "The serious thing in a silly voice",
    description: "Or the other way around.",
    example: "How to be middle class as a pro",
    exampleViews: "1.08M",
    frame: "How to ___ like a pro.",
    blankCount: 1,
  },
  {
    id: "little_scene",
    number: 7,
    name: "The little scene",
    description: "A person, a place and something about to go wrong.",
    example: "Today, my kids finally believe I have a real job",
    exampleViews: "406K",
    frame: 'My ___ looked at ___ and said "___."',
    blankCount: 3,
  },
  {
    id: "ready_made_result",
    number: 8,
    name: "The ready-made result",
    description: "They can see themselves using it.",
    example: "Products under $250 that genuinely improve your life",
    exampleViews: "1.7M",
    frame: "___ things under $___ that ___.",
    blankCount: 3,
  },
];

export type FiveLineSlotStage = "cliche" | "too_clever" | "voice";

export interface FiveLineSlotMeta {
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly stage: FiveLineSlotStage;
  readonly label: string;
  readonly guidance: string;
}

export const FIVE_LINE_HOOK_SLOTS: readonly FiveLineSlotMeta[] = [
  {
    slot: 1,
    stage: "cliche",
    label: "Line 1 — Cliché (top of drawer)",
    guidance: "First instinct is almost always a cliché. Write it to clear it out.",
  },
  {
    slot: 2,
    stage: "cliche",
    label: "Line 2 — Cliché (still safe)",
    guidance: "Still warm-up territory. Keep pushing past safe phrasing.",
  },
  {
    slot: 3,
    stage: "too_clever",
    label: "Line 3 — Too clever",
    guidance: "Usually tries too hard to sound smart or witty. Notice the strain.",
  },
  {
    slot: 4,
    stage: "voice",
    label: "Line 4 — Real voice",
    guidance: "Your natural human voice starts showing up here.",
  },
  {
    slot: 5,
    stage: "voice",
    label: "Line 5 — Real voice",
    guidance: "Plain, concrete, and unmistakably yours. Usually the keeper.",
  },
];

export interface FiveLineEvaluation {
  readonly complete: boolean;
  readonly filledCount: number;
  readonly duplicateSlots: readonly number[];
  readonly selectedSlot: number | null;
  readonly selectedStage: FiveLineSlotStage | null;
  readonly warnings: readonly string[];
}

export function getHookArchetype(id: HookArchetypeId): HookArchetype {
  const found = HOOK_ARCHETYPES.find((item) => item.id === id);
  if (found !== undefined) {
    return found;
  }
  throw new Error(`Unknown hook archetype: ${id}`);
}

export function fillHookFrame(id: HookArchetypeId, values: readonly string[]): string {
  const archetype = getHookArchetype(id);
  let filled = archetype.frame;
  for (const value of values) {
    const cleaned = value.trim();
    if (cleaned.length > 0 && filled.includes("___")) {
      filled = filled.replace("___", cleaned);
    }
  }
  return filled;
}

function findDuplicateSlots(normalizedLines: readonly string[]): number[] {
  const seen = new Set<string>();
  const duplicateSlots: number[] = [];
  for (let index = 0; index < normalizedLines.length; index += 1) {
    const line = normalizedLines[index] ?? "";
    if (line.length === 0) {
      continue;
    }
    const key = line.toLowerCase();
    if (seen.has(key)) {
      duplicateSlots.push(index + 1);
    } else {
      seen.add(key);
    }
  }
  return duplicateSlots;
}

export function evaluateFiveLineHooks(
  lines: readonly string[],
  selectedSlot?: number,
): FiveLineEvaluation {
  const normalizedLines = [0, 1, 2, 3, 4].map((index) => normalizeWhitespace(lines[index] ?? ""));
  const filledCount = normalizedLines.filter((line) => line.length > 0).length;
  const duplicateSlots = findDuplicateSlots(normalizedLines);

  const warnings: string[] = [];
  if (filledCount < 5) {
    warnings.push(
      `Only ${String(filledCount)}/5 hook lines drafted. Draft all 5 — lines 1–2 are clichés, line 3 is too clever, and lines 4–5 sound like you.`,
    );
  }
  if (duplicateSlots.length > 0) {
    warnings.push(
      `Duplicate hook lines detected in slot(s) ${duplicateSlots.join(", ")}. Push for genuinely different angles.`,
    );
  }

  const validSelectedSlot =
    selectedSlot !== undefined && selectedSlot >= 1 && selectedSlot <= 5 ? selectedSlot : null;
  const selectedMeta =
    validSelectedSlot === null ? null : (FIVE_LINE_HOOK_SLOTS[validSelectedSlot - 1] ?? null);
  const selectedStage = selectedMeta === null ? null : selectedMeta.stage;

  if (selectedMeta !== null && selectedMeta.stage === "cliche" && filledCount < 5) {
    warnings.push(
      `You selected slot #${String(selectedMeta.slot)} (${selectedMeta.stage}) before drafting lines 4–5.`,
    );
  }

  return {
    complete: filledCount === 5 && duplicateSlots.length === 0,
    filledCount,
    duplicateSlots,
    selectedSlot: validSelectedSlot,
    selectedStage,
    warnings,
  };
}
