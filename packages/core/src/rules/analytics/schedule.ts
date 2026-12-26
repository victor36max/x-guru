export type DailySlotId =
  | "read_topics"
  | "write_posts"
  | "quote_train"
  | "replies_and_names"
  | "daily_log"
  | "collect_tomorrow";

export interface DailyScheduleSlot {
  readonly id: DailySlotId;
  readonly minutes: number;
  readonly action: string;
  readonly why: string;
}

export const SIXTY_MINUTE_SCHEDULE: readonly DailyScheduleSlot[] = [
  {
    id: "read_topics",
    minutes: 10,
    action: "Read your three topics. Save two posts that are climbing",
    why: "You need to know what people are talking about today",
  },
  {
    id: "write_posts",
    minutes: 15,
    action: "Write two posts of your own, five first lines for each",
    why: "The hook takes longer than the post. That's normal",
  },
  {
    id: "quote_train",
    minutes: 5,
    action: "Quote one climbing post with one strong sentence",
    why: "The train",
  },
  {
    id: "replies_and_names",
    minutes: 20,
    action: "Answer everyone who wrote to you, then five real replies elsewhere",
    why: "Names, not views",
  },
  {
    id: "daily_log",
    minutes: 5,
    action: "Write down: followers, best post, one thing that was strange",
    why: "In a month this will be the most valuable page you own",
  },
  {
    id: "collect_tomorrow",
    minutes: 5,
    action: "Collect three lines for tomorrow",
    why: "You never want to meet an empty page in the morning",
  },
] as const;

export interface TwentyMinuteBlock {
  readonly block: "morning" | "lunch" | "evening";
  readonly minutes: 20;
  readonly slotBreakdown: readonly {
    readonly slotId: DailySlotId;
    readonly minutes: number;
    readonly focus: string;
  }[];
  readonly opensTwoHourAuditionWindow: boolean;
}

export const TWENTY_TWENTY_TWENTY_BLOCKS: readonly TwentyMinuteBlock[] = [
  {
    block: "morning",
    minutes: 20,
    slotBreakdown: [
      { slotId: "read_topics", minutes: 10, focus: "Read 3 topics, save 2 climbing posts" },
      { slotId: "write_posts", minutes: 10, focus: "Write Post #1 (5 first lines) and publish" },
    ],
    opensTwoHourAuditionWindow: true,
  },
  {
    block: "lunch",
    minutes: 20,
    slotBreakdown: [
      { slotId: "write_posts", minutes: 5, focus: "Write Post #2 (5 first lines) and publish" },
      { slotId: "quote_train", minutes: 5, focus: "Quote 1 climbing post with 1 strong sentence" },
      {
        slotId: "replies_and_names",
        minutes: 10,
        focus: "Answer early replies from morning window + 2 external replies",
      },
    ],
    opensTwoHourAuditionWindow: true,
  },
  {
    block: "evening",
    minutes: 20,
    slotBreakdown: [
      {
        slotId: "replies_and_names",
        minutes: 10,
        focus: "Answer everyone who wrote to you + remaining 3 external replies",
      },
      { slotId: "daily_log", minutes: 5, focus: "Log followers, best post, 1 strange thing" },
      { slotId: "collect_tomorrow", minutes: 5, focus: "Collect 3 lines for tomorrow" },
    ],
    opensTwoHourAuditionWindow: false,
  },
] as const;

export const BASELINE_DAILY_MINUTES = 60;
export const THREE_HOUR_DAILY_MINUTES = 180;
export const BASELINE_MINUTES_PER_ORIGINAL_POST = 7.5;
export const MAX_BEHAVIORAL_REPLIES_PER_DAY = 80;

export interface VolumeScalingAllocation {
  readonly availableMinutes: number;
  readonly scaleFactor: number;
  readonly originalPostsTarget: number;
  readonly hooksPerPost: 5;
  readonly minutesPerOriginalPost: number;
  readonly movingTrainQuotesTarget: number;
  readonly externalRepliesTarget: number;
  readonly readTopicsMinutes: number;
  readonly writePostsMinutes: number;
  readonly quoteTrainMinutes: number;
  readonly repliesMinutes: number;
  readonly dailyLogMinutes: number;
  readonly collectTomorrowMinutes: number;
  readonly spacedAuditionWindows: number;
  readonly scalingPrinciple: string;
}

function allocateCompactSchedule(availableMinutes: number): VolumeScalingAllocation {
  const ratio = availableMinutes / BASELINE_DAILY_MINUTES;
  const originalPostsTarget = Math.max(1, Math.round(2 * ratio));
  const readTopicsMinutes = Math.max(5, Math.round(10 * ratio));
  const dailyLogMinutes = Math.max(2, Math.round(5 * ratio));
  const collectTomorrowMinutes = Math.max(2, Math.round(5 * ratio));
  const quoteTrainMinutes = availableMinutes >= 40 ? Math.max(3, Math.round(5 * ratio)) : 0;
  const writePostsMinutes = Math.max(5, Math.round(15 * ratio));
  const repliesMinutes = Math.max(
    3,
    availableMinutes -
      readTopicsMinutes -
      writePostsMinutes -
      quoteTrainMinutes -
      dailyLogMinutes -
      collectTomorrowMinutes,
  );

  return {
    availableMinutes,
    scaleFactor: ratio,
    originalPostsTarget,
    hooksPerPost: 5,
    minutesPerOriginalPost: writePostsMinutes / originalPostsTarget,
    movingTrainQuotesTarget: quoteTrainMinutes > 0 ? 1 : 0,
    externalRepliesTarget: Math.max(2, Math.round(5 * ratio)),
    readTopicsMinutes,
    writePostsMinutes,
    quoteTrainMinutes,
    repliesMinutes,
    dailyLogMinutes,
    collectTomorrowMinutes,
    spacedAuditionWindows: originalPostsTarget,
    scalingPrinciple: "Run the compact 20/20/20 sprint without cutting hooks or replies.",
  };
}

function allocateScaledVolumeSchedule(availableMinutes: number): VolumeScalingAllocation {
  const scaleFactor = availableMinutes / BASELINE_DAILY_MINUTES;
  const dailyLogMinutes = 5;
  const collectTomorrowMinutes = 5;
  const readTopicsMinutes = Math.min(25, Math.round(10 + (scaleFactor - 1) * 5));
  const remainingMinutes =
    availableMinutes - dailyLogMinutes - collectTomorrowMinutes - readTopicsMinutes;

  const writePostsMinutes = Math.round(remainingMinutes * 0.5);
  const quoteTrainMinutes = Math.round(remainingMinutes * 0.15);
  const repliesMinutes = remainingMinutes - writePostsMinutes - quoteTrainMinutes;

  const originalPostsTarget = Math.max(
    2,
    Math.floor(writePostsMinutes / BASELINE_MINUTES_PER_ORIGINAL_POST),
  );

  return {
    availableMinutes,
    scaleFactor,
    originalPostsTarget,
    hooksPerPost: 5,
    minutesPerOriginalPost: writePostsMinutes / originalPostsTarget,
    movingTrainQuotesTarget: Math.max(1, Math.floor(quoteTrainMinutes / 5)),
    externalRepliesTarget: Math.min(
      MAX_BEHAVIORAL_REPLIES_PER_DAY,
      Math.max(5, Math.round(5 * scaleFactor)),
    ),
    readTopicsMinutes,
    writePostsMinutes,
    quoteTrainMinutes,
    repliesMinutes,
    dailyLogMinutes,
    collectTomorrowMinutes,
    spacedAuditionWindows: Math.min(originalPostsTarget, 6),
    scalingPrinciple:
      "Do not make posts longer as time grows — ship more posts across spaced 2-hour audition windows.",
  };
}

export function allocateDailyVolumeSchedule(availableMinutes: number): VolumeScalingAllocation {
  if (!Number.isFinite(availableMinutes) || availableMinutes < 20) {
    throw new RangeError("availableMinutes must be a finite number >= 20");
  }
  return availableMinutes <= BASELINE_DAILY_MINUTES
    ? allocateCompactSchedule(availableMinutes)
    : allocateScaledVolumeSchedule(availableMinutes);
}
