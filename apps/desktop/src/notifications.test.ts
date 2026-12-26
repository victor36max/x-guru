import { describe, expect, it } from "vitest";
import { createDesktopNotificationEngine } from "./notifications.js";
import type { DesktopLiveState, DesktopNotificationPayload } from "./types.js";

function makeBaseState(overrides?: Partial<DesktopLiveState>): DesktopLiveState {
  return {
    snapshot: {
      timestamp: "2026-12-27T10:00:00.000Z",
      xApiEnabled: false,
      activeAuditions: [],
      breakoutAlerts: [],
      dailyReplyCap: { replyDate: "2026-12-27", count: 5, capStatus: "ok" },
      expiredScratchCount: 0,
    },
    sprint: {
      sprintDate: "2026-12-27",
      block1Completed: false,
      block2Completed: false,
      block3Completed: false,
      tomorrowLinesCount: 0,
      offlineAnchorCompleted: false,
    },
    offlineAnchor: "Evening walk with kids",
    spacedQueue: [],
    ...overrides,
  };
}

function makeAuditionState(
  views: number,
  checksOverride?: { readonly isOriginal?: boolean; readonly isSmallAccount?: boolean },
): DesktopLiveState {
  const base = makeBaseState();
  const isOriginal = checksOverride?.isOriginal ?? true;
  const isSmallAccount = checksOverride?.isSmallAccount ?? true;
  return makeBaseState({
    snapshot: {
      ...base.snapshot,
      activeAuditions: [
        {
          postId: "post-1",
          bodyPreview: "Four lines about shipping local-first tools",
          publishedAt: "2026-12-27T10:00:00.000Z",
          auditionEndsAt: "2026-12-27T12:00:00.000Z",
          views,
          audition: {
            state: "active",
            eligible: isOriginal && isSmallAccount,
            targetFeedPosition: 16,
            ageHours: 1,
            remainingWindowMs: 3_600_000,
            remainingViewsToCap: Math.max(0, 200 - views),
            likeToViewRate: 0.08,
            checks: {
              isOriginal,
              isSmallAccount,
              isWithinWindow: true,
              isUnderViewCap: views < 200,
            },
          },
        },
      ],
    },
  });
}

function makeBreakoutAndQueueState(): DesktopLiveState {
  return makeBaseState({
    snapshot: {
      ...makeBaseState().snapshot,
      breakoutAlerts: [
        {
          postId: "p-expired",
          triggered: true,
          multiplier: 20,
          rollingMedianViews: 100,
          elapsedHours: 50,
          urgency: "expired_past_48h",
          sameDayDeadlineMs: Date.parse("2026-12-25T12:00:00.000Z"),
          steps: [],
        },
        {
          postId: "p-v2",
          triggered: true,
          multiplier: 7.5,
          rollingMedianViews: 120,
          elapsedHours: 4,
          urgency: "immediate_same_day",
          sameDayDeadlineMs: Date.parse("2026-12-27T22:00:00.000Z"),
          steps: [],
        },
      ],
    },
    spacedQueue: [
      {
        id: "q-ungated",
        bodyPreview: "No",
        scheduledFor: "2026-12-27T13:00:00.000Z",
        gatePassed: false,
      },
      {
        id: "q-future",
        bodyPreview: "Later",
        scheduledFor: "2026-12-27T16:00:00.000Z",
        gatePassed: true,
      },
      {
        id: "q-due",
        bodyPreview: "Ready post",
        scheduledFor: "2026-12-27T13:55:00.000Z",
        gatePassed: true,
      },
    ],
  });
}

function makeSprintState(
  b1: boolean,
  b2: boolean,
  b3: boolean,
  offlineAnchorCompleted = false,
): DesktopLiveState {
  return makeBaseState({
    sprint: {
      sprintDate: "2026-12-27",
      block1Completed: b1,
      block2Completed: b2,
      block3Completed: b3,
      tomorrowLinesCount: 0,
      offlineAnchorCompleted,
    },
  });
}

describe("DesktopNotificationEngine — 2h Audition checkpoints", () => {
  it("ignores >50K or non-original posts for 2h Audition checkpoints", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });
    const halfwayMs = Date.parse("2026-12-27T11:05:00.000Z");

    engine.evaluateState(makeAuditionState(210, { isOriginal: false }), halfwayMs);
    engine.evaluateState(makeAuditionState(210, { isSmallAccount: false }), halfwayMs);
    expect(received).toStrictEqual([]);
  });

  it("emits halfway, 15m left, 200 views cleared, and ended checkpoints without duplicates", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });

    engine.evaluateState(makeAuditionState(120), Date.parse("2026-12-27T11:05:00.000Z"));
    expect(received.map((n) => n.id)).toStrictEqual(["audition:halfway:post-1"]);

    engine.evaluateState(makeAuditionState(140), Date.parse("2026-12-27T11:10:00.000Z"));
    expect(received).toHaveLength(1);

    engine.evaluateState(makeAuditionState(210), Date.parse("2026-12-27T11:50:00.000Z"));
    expect(received.map((n) => n.id)).toStrictEqual([
      "audition:halfway:post-1",
      "audition:cleared:post-1",
      "audition:final15:post-1",
    ]);

    engine.evaluateState(makeAuditionState(220), Date.parse("2026-12-27T12:01:00.000Z"));
    expect(received.at(-1)?.id).toBe("audition:ended:post-1");

    engine.reset();
    received.length = 0;
    engine.evaluateState(makeAuditionState(90), Date.parse("2026-12-27T10:30:00.000Z"));
    engine.evaluateState(makeBaseState(), Date.parse("2026-12-27T12:05:00.000Z"));
    expect(received.map((n) => n.id)).toStrictEqual(["audition:ended:post-1"]);
  });
});

describe("DesktopNotificationEngine — V2 breakouts & spaced queue", () => {
  it("emits >=5x V2 breakout alerts and opt-in spaced_queue reminders for gated due posts", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });
    engine.evaluateState(makeBreakoutAndQueueState(), Date.parse("2026-12-27T14:00:00.000Z"));

    expect(received).toHaveLength(2);
    expect(received[0]?.category).toBe("v2_breakout");
    expect(received[0]?.route).toBe("/studio");
    expect(received[1]?.category).toBe("spaced_queue_reminder");
    expect(received[1]?.body).toContain("review & ship manually");
  });
});

describe("DesktopNotificationEngine — sprint transitions & offline anchor", () => {
  it("emits 20-min sprint transitions and 60-minute wrap-up via server sync", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });
    const nowMs = Date.parse("2026-12-27T18:00:00.000Z");

    engine.evaluateState(makeSprintState(false, false, false), nowMs);
    engine.evaluateState(makeSprintState(true, false, false), nowMs);
    expect(received.map((n) => n.id)).toStrictEqual(["sprint:transition:2026-12-27:1"]);

    engine.evaluateState(makeSprintState(true, true, false), nowMs);
    expect(received.at(-1)?.id).toBe("sprint:transition:2026-12-27:2");

    engine.evaluateState(makeSprintState(true, true, true), nowMs);
    expect(received.at(-1)?.title).toBe("60 minutes done — offline anchor time");
    expect(received.at(-1)?.body).toContain("Evening walk with kids");
  });
});

describe("DesktopNotificationEngine — restart guards & out-of-order sprints", () => {
  it("does not re-fire 60-minute wrap-up on app restart or when offline anchor is already done", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });
    const nowMs = Date.parse("2026-12-27T19:00:00.000Z");

    // First hydration after app restart when all 3 blocks are already complete
    engine.evaluateState(makeSprintState(true, true, true, false), nowMs);
    expect(received).toStrictEqual([]);

    // Transition where offlineAnchorCompleted is already true
    engine.reset();
    engine.evaluateState(makeSprintState(true, true, false, false), nowMs);
    engine.evaluateState(makeSprintState(true, true, true, true), nowMs);
    expect(received).toStrictEqual([]);

    // Out-of-order Block 3 server transition points to Block 1 (never Block 3)
    engine.reset();
    engine.evaluateState(makeSprintState(false, false, false, false), nowMs);
    engine.evaluateState(makeSprintState(false, false, true, false), nowMs);
    expect(received.at(-1)?.id).toBe("sprint:transition:2026-12-27:3");
    expect(received.at(-1)?.body).toContain("Block 1");
  });
});

describe("DesktopNotificationEngine — local sprint notifications", () => {
  it("emits local sprint block transitions (including out-of-order Block 3) and fallback offline anchor copy", () => {
    const received: DesktopNotificationPayload[] = [];
    const engine = createDesktopNotificationEngine((item) => {
      received.push(item);
    });

    engine.notifySprintBlockComplete({
      sprintDate: "2026-12-28",
      blockNumber: 1,
      completedBlocks: [1],
      allSixtyMinutesDone: false,
      offlineAnchor: "",
    });
    expect(received[0]?.category).toBe("sprint_transition");
    expect(received[0]?.body).toContain("Block 2");

    engine.notifySprintBlockComplete({
      sprintDate: "2026-12-28",
      blockNumber: 3,
      completedBlocks: [1, 3],
      allSixtyMinutesDone: false,
      offlineAnchor: "",
    });
    expect(received[1]?.body).toContain("Block 2");
    expect(received[1]?.body).not.toContain("return for Block 3");

    engine.notifySprintBlockComplete({
      sprintDate: "2026-12-28",
      blockNumber: 2,
      completedBlocks: [1, 2, 3],
      allSixtyMinutesDone: true,
      offlineAnchor: "   ",
    });
    expect(received[2]?.category).toBe("offline_anchor");
    expect(received[2]?.body).toContain("Protect your attention");
  });
});
