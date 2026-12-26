import { expect, test } from "vitest";
import {
  BASELINE_DAILY_MINUTES,
  SIXTY_MINUTE_SCHEDULE,
  THIRTY_DAY_QUESTS,
  THREE_HOUR_DAILY_MINUTES,
  TWENTY_TWENTY_TWENTY_BLOCKS,
  allocateDailyVolumeSchedule,
  evaluateMonthFocusGuard,
  evaluateQuestProgress,
  getQuestDay,
} from "./index.js";

test("Ch 19: matches exact 10/15/5/20/5/5 = 60 min breakdown and 20/20/20 blocks", () => {
  expect(SIXTY_MINUTE_SCHEDULE.map((slot) => slot.minutes)).toEqual([10, 15, 5, 20, 5, 5]);
  let totalMinutes = 0;
  for (const slot of SIXTY_MINUTE_SCHEDULE) {
    totalMinutes += slot.minutes;
  }
  expect(totalMinutes).toBe(BASELINE_DAILY_MINUTES);

  expect(TWENTY_TWENTY_TWENTY_BLOCKS.map((block) => block.minutes)).toEqual([20, 20, 20]);
  for (const block of TWENTY_TWENTY_TWENTY_BLOCKS) {
    let slotSum = 0;
    for (const item of block.slotBreakdown) {
      slotSum += item.minutes;
    }
    expect(slotSum).toBe(20);
  }
});

test("Ch 19: scales 3-hour availability into more posts rather than longer writing per post", () => {
  const oneHour = allocateDailyVolumeSchedule(BASELINE_DAILY_MINUTES);
  const threeHours = allocateDailyVolumeSchedule(THREE_HOUR_DAILY_MINUTES);

  expect(oneHour.originalPostsTarget).toBe(2);
  expect(oneHour.movingTrainQuotesTarget).toBe(1);
  expect(oneHour.dailyLogMinutes).toBe(5);
  expect(oneHour.collectTomorrowMinutes).toBe(5);

  expect(threeHours.originalPostsTarget).toBeGreaterThanOrEqual(8);
  expect(threeHours.minutesPerOriginalPost).toBeLessThanOrEqual(8);
  expect(threeHours.dailyLogMinutes).toBe(5);
  expect(threeHours.collectTomorrowMinutes).toBe(5);
  expect(threeHours.externalRepliesTarget).toBeLessThanOrEqual(80);

  const compact = allocateDailyVolumeSchedule(30);
  expect(compact.originalPostsTarget).toBe(1);
  expect(compact.movingTrainQuotesTarget).toBe(0);
  expect(() => allocateDailyVolumeSchedule(10)).toThrow(RangeError);
});

test("Ch 20: contains all 30 unique sequential quest days across the 4 phases", () => {
  expect(THIRTY_DAY_QUESTS).toHaveLength(30);

  for (let day = 1; day <= 30; day += 1) {
    const quest = getQuestDay(day);
    expect(quest).toBeDefined();
    expect(quest?.day).toBe(day);
    expect(quest?.task.length).toBeGreaterThan(10);
  }

  expect(getQuestDay(1)?.phase).toBe("get_a_face");
  expect(getQuestDay(7)?.phase).toBe("get_a_face");
  expect(getQuestDay(8)?.phase).toBe("make_noise");
  expect(getQuestDay(14)?.phase).toBe("make_noise");
  expect(getQuestDay(15)?.phase).toBe("find_the_shape");
  expect(getQuestDay(21)?.phase).toBe("find_the_shape");
  expect(getQuestDay(22)?.phase).toBe("ride_it");
  expect(getQuestDay(23)?.dailyPostTarget).toBe(3);
  expect(getQuestDay(30)?.phase).toBe("ride_it");
  expect(getQuestDay(0)).toBeUndefined();
  expect(getQuestDay(31)).toBeUndefined();
});

test("Ch 20: tracks quest progress cleanly and detects completion", () => {
  const start = evaluateQuestProgress([]);
  expect(start.completedCount).toBe(0);
  expect(start.nextDay?.day).toBe(1);

  const partial = evaluateQuestProgress([1, 2, 2, 3, 99]);
  expect(partial.completedCount).toBe(3);
  expect(partial.nextDay?.day).toBe(4);
  expect(partial.completionPercent).toBe(10);

  const allDays = Array.from({ length: 30 }, (_, index) => index + 1);
  const done = evaluateQuestProgress(allDays);
  expect(done.isComplete).toBe(true);
  expect(done.nextDay).toBeUndefined();
  expect(done.completionPercent).toBe(100);
});

test("Ch 20: enforces Month 1 quest and Month 2 series focus (>=70%)", () => {
  expect(
    evaluateMonthFocusGuard({
      accountAgeDays: 15,
      totalPostsInWindow: 20,
      seriesPostsInWindow: 0,
      winningShapePostsInWindow: 0,
    }).phase,
  ).toBe("month_1_quest");

  expect(
    evaluateMonthFocusGuard({
      accountAgeDays: 45,
      totalPostsInWindow: 20,
      seriesPostsInWindow: 15,
      winningShapePostsInWindow: 15,
    }).onTrack,
  ).toBe(true);

  expect(
    evaluateMonthFocusGuard({
      accountAgeDays: 45,
      totalPostsInWindow: 20,
      seriesPostsInWindow: 10,
      winningShapePostsInWindow: 10,
    }).distractionAlert,
  ).toBe(true);
});

test("Ch 20: enforces Month 3 anti-distraction guard (>=80%) and post-90d compound", () => {
  const m3Podcast = evaluateMonthFocusGuard({
    accountAgeDays: 75,
    totalPostsInWindow: 30,
    seriesPostsInWindow: 25,
    winningShapePostsInWindow: 27,
    offFormatSideProjectsStarted: 1,
  });
  expect(m3Podcast.phase).toBe("month_3_scale_winner");
  expect(m3Podcast.distractionAlert).toBe(true);

  expect(
    evaluateMonthFocusGuard({
      accountAgeDays: 75,
      totalPostsInWindow: 30,
      seriesPostsInWindow: 25,
      winningShapePostsInWindow: 25,
    }).onTrack,
  ).toBe(true);

  const post90 = evaluateMonthFocusGuard({
    accountAgeDays: 120,
    totalPostsInWindow: 20,
    seriesPostsInWindow: 10,
    winningShapePostsInWindow: 14,
  });
  expect(post90.phase).toBe("post_90_day_compound");
  expect(post90.onTrack).toBe(true);
});
