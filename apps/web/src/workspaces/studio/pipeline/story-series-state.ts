import type { StoryDto } from "../../../lib";

export interface PipelineStepDef {
  readonly step: number;
  readonly key: string;
  readonly shortLabel: string;
  readonly title: string;
  readonly minutesHint: string;
}

export const STORY_SERIES_STEPS: readonly PipelineStepDef[] = [
  { step: 1, key: "story", shortLabel: "1. Story", title: "Pick Lived Story", minutesHint: "1m" },
  {
    step: 2,
    key: "kill_insider",
    shortLabel: "2. Kill Insider",
    title: "Kill the Insider First Try",
    minutesHint: "1m",
  },
  {
    step: 3,
    key: "turn_chair",
    shortLabel: "3. Turn Chair",
    title: "Turn the Chair Around",
    minutesHint: "2m",
  },
  {
    step: 4,
    key: "five_hooks",
    shortLabel: "4. 5 Hooks",
    title: "Write 5 Candidate Hooks",
    minutesHint: "3m",
  },
  {
    step: 5,
    key: "tight_draft",
    shortLabel: "5. Tight Draft",
    title: "Assemble Tight Draft",
    minutesHint: "3m",
  },
  {
    step: 6,
    key: "sendability",
    shortLabel: "6. Sendability",
    title: "Who Sends It to Whom?",
    minutesHint: "1m",
  },
  {
    step: 7,
    key: "seeded_comment",
    shortLabel: "7. 1st Comment",
    title: "Seeded Playful First Comment",
    minutesHint: "1m",
  },
  {
    step: 8,
    key: "v2_placeholder",
    shortLabel: "8. V2 Hook",
    title: "Same-Day V2 Placeholder",
    minutesHint: "1m",
  },
  {
    step: 9,
    key: "series_extractor",
    shortLabel: "9. Series Frame",
    title: "Extract Repeatable Series Template",
    minutesHint: "2m",
  },
];

export interface StoryPipelineState {
  readonly storyId: string | null;
  readonly storyText: string;
  readonly insiderDraft: string;
  readonly insiderKilled: boolean;
  readonly turnedChairAngle: string;
  readonly hooks: readonly [string, string, string, string, string];
  readonly selectedHookIndex: number;
  readonly tightDraft: string;
  readonly sendabilityWho: string;
  readonly sendabilityWhy: string;
  readonly seededFirstComment: string;
  readonly v2Placeholder: string;
  readonly seriesTemplate: string;
  readonly nextEpisodes: string;
}

export function buildSchoolAccountantExample(): StoryPipelineState {
  return {
    storyId: null,
    storyText:
      "Every June, the school buys things it doesn't need because money that isn't spent disappears from next year's budget. Last June it was 41 whiteboards for 22 classrooms.",
    insiderDraft: "Some thoughts on public budgeting and fiscal year-end allocation.",
    insiderKilled: true,
    turnedChairAngle:
      "What did your company buy in the last week of the budget just so it wouldn't expire?",
    hooks: [
      "My school bought 41 whiteboards in June. We have 22 classrooms.",
      "The most expensive week of the year is the last one.",
      "How to spend $9,000 in four days like a pro.",
      "Tell me the dumbest thing your office bought because the money was about to expire.",
      "I sign for things that nobody wants. Here's the list.",
    ],
    selectedHookIndex: 0,
    tightDraft: [
      "My school bought 41 whiteboards in June. We have 22 classrooms.",
      "",
      "If we don't spend the money, we lose it next year. So every June I become the richest person in the building for four days.",
      "",
      "This year: whiteboards. Last year: 300 left-handed scissors.",
      "",
      "What did your office buy in the last week of the budget?",
    ].join("\n"),
    sendabilityWho: "a nurse or coworker in a big organization",
    sendabilityWhy: "their office bought something even sillier right before fiscal year-end",
    seededFirstComment: "Still looking for a home for 294 pairs of left-handed scissors )",
    v2Placeholder:
      "I read 400 comments. Here are the 20 dumbest things bought with expiring budget money.",
    seriesTemplate: "The dumbest things that ___ bought",
    nextEpisodes: "Hospitals\nArmies\nCouples in their first year of marriage",
  };
}

export function buildPipelineFromStory(story: StoryDto): StoryPipelineState {
  const summary = `${story.title}: ${story.sharpDetail} (${story.onlyIKnowFact})`;
  return {
    storyId: story.id,
    storyText: summary,
    insiderDraft: `Some thoughts on ${story.title.toLowerCase()}.`,
    insiderKilled: false,
    turnedChairAngle: `Where have you seen ${story.title.toLowerCase()} happen in your own work?`,
    hooks: [
      story.onlyIKnowFact,
      story.sharpDetail,
      `Nobody talks about what ${story.title.toLowerCase()} actually costs.`,
      `Your team repeats this exact ${story.title.toLowerCase()} mistake every quarter.`,
      "",
    ],
    selectedHookIndex: 0,
    tightDraft: `${story.onlyIKnowFact}\n\n${story.sharpDetail}\n\nWhat happened the last time you saw this?`,
    sendabilityWho: "",
    sendabilityWhy: "",
    seededFirstComment: "",
    v2Placeholder: `Read every comment. Here are the sharpest reader stories about ${story.title.toLowerCase()}.`,
    seriesTemplate: `Real receipts from ___`,
    nextEpisodes: "",
  };
}

export function isPipelineStepComplete(step: number, state: StoryPipelineState): boolean {
  switch (step) {
    case 1: {
      return state.storyText.trim().length >= 12;
    }
    case 2: {
      return state.insiderKilled;
    }
    case 3: {
      return state.turnedChairAngle.trim().length >= 10;
    }
    case 4: {
      return state.hooks.filter((h) => h.trim().length > 0).length >= 3;
    }
    case 5: {
      return state.tightDraft.trim().length >= 20;
    }
    case 6: {
      return state.sendabilityWho.trim().length >= 3 && state.sendabilityWhy.trim().length >= 5;
    }
    case 7: {
      return state.seededFirstComment.trim().length >= 3;
    }
    case 8: {
      return state.v2Placeholder.trim().length >= 10;
    }
    case 9: {
      return state.seriesTemplate.trim().length >= 6;
    }
    default: {
      return false;
    }
  }
}
