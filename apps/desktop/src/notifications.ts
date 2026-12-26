import { evaluateAuditionCheckpoints, pushUniqueNotification } from "./notifications-audition.js";
import type { DesktopLiveState, DesktopNotificationPayload, SprintBlockSnapshot } from "./types.js";

export type NotificationDispatcher = (notification: DesktopNotificationPayload) => void;

export interface DesktopNotificationEngine {
  evaluateState(state: DesktopLiveState, nowMs: number): readonly DesktopNotificationPayload[];
  notifySprintBlockComplete(event: {
    readonly sprintDate: string;
    readonly blockNumber: 1 | 2 | 3;
    readonly completedBlocks?: readonly (1 | 2 | 3)[];
    readonly allSixtyMinutesDone: boolean;
    readonly offlineAnchor: string;
  }): readonly DesktopNotificationPayload[];
  reset(): void;
}

function buildOfflineAnchorBody(offlineAnchor: string): string {
  const trimmed = offlineAnchor.trim();
  if (trimmed.length > 0) {
    return `Step away from impressions. Offline anchor: ${trimmed}`;
  }
  return "Step away from impressions. Protect your attention until tomorrow's 60-minute sprint.";
}

function findNextRemainingBlock(
  blockNumber: 1 | 2 | 3,
  completedBlocks: readonly (1 | 2 | 3)[],
): 1 | 2 | 3 | null {
  const done = new Set<1 | 2 | 3>([...completedBlocks, blockNumber]);
  for (const candidate of [1, 2, 3] as const) {
    if (candidate > blockNumber && !done.has(candidate)) {
      return candidate;
    }
  }
  for (const candidate of [1, 2, 3] as const) {
    if (!done.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

function listCompletedBlocks(sprint: SprintBlockSnapshot): (1 | 2 | 3)[] {
  const blocks: (1 | 2 | 3)[] = [];
  if (sprint.block1Completed) {
    blocks.push(1);
  }
  if (sprint.block2Completed) {
    blocks.push(2);
  }
  if (sprint.block3Completed) {
    blocks.push(3);
  }
  return blocks;
}

function evaluateBreakoutAlerts(
  state: DesktopLiveState,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
): void {
  for (const alert of state.snapshot.breakoutAlerts) {
    if (!alert.triggered || alert.urgency === "expired_past_48h") {
      continue;
    }
    pushUniqueNotification(sentKeys, emitted, {
      id: `breakout:${alert.postId}`,
      category: "v2_breakout",
      title: `V2 Breakout Alert (${alert.multiplier.toFixed(1)}x median)`,
      body: "Drop today's plan: answer comments, mine 'you forgot', and ship V2 same day.",
      route: "/studio",
    });
  }
}

function evaluateSpacedQueueReminders(
  state: DesktopLiveState,
  nowMs: number,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
): void {
  for (const item of state.spacedQueue) {
    if (!item.gatePassed) {
      continue;
    }
    const scheduledMs = Date.parse(item.scheduledFor);
    if (Number.isNaN(scheduledMs) || scheduledMs > nowMs) {
      continue;
    }
    const preview = item.bodyPreview.trim() || "Gated post";
    pushUniqueNotification(sentKeys, emitted, {
      id: `spaced:${item.id}:${item.scheduledFor}`,
      category: "spaced_queue_reminder",
      title: "Spaced Queue Post Ready to Ship",
      body: `"${preview.slice(0, 64)}" passed 5-Check Gate. Open Studio to review & ship manually.`,
      route: "/studio",
    });
  }
}

function evaluateServerBlockTransitions(
  prev: SprintBlockSnapshot,
  next: SprintBlockSnapshot,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
): void {
  const completed = listCompletedBlocks(next);
  if (completed.length === 3) {
    return;
  }
  const transitions: readonly {
    readonly block: 1 | 2 | 3;
    readonly becameDone: boolean;
    readonly label: string;
  }[] = [
    { block: 1, becameDone: !prev.block1Completed && next.block1Completed, label: "Morning" },
    { block: 2, becameDone: !prev.block2Completed && next.block2Completed, label: "Lunch" },
    { block: 3, becameDone: !prev.block3Completed && next.block3Completed, label: "Evening" },
  ];

  for (const item of transitions) {
    if (!item.becameDone) {
      continue;
    }
    const nextBlock = findNextRemainingBlock(item.block, completed);
    const nextCopy =
      nextBlock === null
        ? "Return for your next 20-minute block (20/20/20 cadence)."
        : `Return for Block ${String(nextBlock)} (20/20/20 cadence).`;
    pushUniqueNotification(sentKeys, emitted, {
      id: `sprint:transition:${next.sprintDate}:${String(item.block)}`,
      category: "sprint_transition",
      title: `20-Min Sprint Block ${String(item.block)} Complete`,
      body: `${item.label} block locked in. ${nextCopy}`,
      route: "/",
    });
  }
}

function evaluateSprintTransitionsFromServer(
  prevSprint: SprintBlockSnapshot | null,
  nextSprint: SprintBlockSnapshot | null,
  offlineAnchor: string,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
): void {
  if (nextSprint === null || prevSprint === null) {
    return;
  }
  const sameDayPrev = prevSprint.sprintDate === nextSprint.sprintDate ? prevSprint : null;
  if (sameDayPrev !== null) {
    evaluateServerBlockTransitions(sameDayPrev, nextSprint, sentKeys, emitted);
  }
  const allDone =
    nextSprint.block1Completed && nextSprint.block2Completed && nextSprint.block3Completed;
  const wasAllDone =
    sameDayPrev !== null &&
    sameDayPrev.block1Completed &&
    sameDayPrev.block2Completed &&
    sameDayPrev.block3Completed;

  if (allDone && !wasAllDone && !nextSprint.offlineAnchorCompleted) {
    pushUniqueNotification(sentKeys, emitted, {
      id: `offline_anchor:${nextSprint.sprintDate}`,
      category: "offline_anchor",
      title: "60 minutes done — offline anchor time",
      body: buildOfflineAnchorBody(offlineAnchor),
      route: "/",
    });
  }
}

function buildLocalSprintNotification(event: {
  readonly sprintDate: string;
  readonly blockNumber: 1 | 2 | 3;
  readonly completedBlocks?: readonly (1 | 2 | 3)[];
  readonly allSixtyMinutesDone: boolean;
  readonly offlineAnchor: string;
}): DesktopNotificationPayload {
  if (event.allSixtyMinutesDone) {
    return {
      id: `offline_anchor:${event.sprintDate}`,
      category: "offline_anchor",
      title: "60 minutes done — offline anchor time",
      body: buildOfflineAnchorBody(event.offlineAnchor),
      route: "/",
    };
  }
  const nextBlock = findNextRemainingBlock(
    event.blockNumber,
    event.completedBlocks ?? [event.blockNumber],
  );
  const body =
    nextBlock === null
      ? "20 minutes elapsed. Step back before your next 20-minute block (20/20/20 cadence)."
      : `20 minutes elapsed. Step back and return for Block ${String(nextBlock)} (20/20/20 cadence).`;
  return {
    id: `sprint:transition:${event.sprintDate}:${String(event.blockNumber)}`,
    category: "sprint_transition",
    title: `20-Min Sprint Block ${String(event.blockNumber)} Complete`,
    body,
    route: "/",
  };
}

export function createDesktopNotificationEngine(
  dispatch: NotificationDispatcher,
): DesktopNotificationEngine {
  const sentKeys = new Set<string>();
  const previousAuditionIds = new Set<string>();
  let previousSprint: SprintBlockSnapshot | null = null;

  function emitAll(
    items: readonly DesktopNotificationPayload[],
  ): readonly DesktopNotificationPayload[] {
    for (const item of items) {
      dispatch(item);
    }
    return items;
  }

  return {
    evaluateState(state, nowMs) {
      const emitted: DesktopNotificationPayload[] = [];
      evaluateAuditionCheckpoints(state, nowMs, sentKeys, emitted, previousAuditionIds);
      evaluateBreakoutAlerts(state, sentKeys, emitted);
      evaluateSpacedQueueReminders(state, nowMs, sentKeys, emitted);
      evaluateSprintTransitionsFromServer(
        previousSprint,
        state.sprint,
        state.offlineAnchor,
        sentKeys,
        emitted,
      );
      previousSprint = state.sprint;
      return emitAll(emitted);
    },
    notifySprintBlockComplete(event) {
      const emitted: DesktopNotificationPayload[] = [];
      pushUniqueNotification(sentKeys, emitted, buildLocalSprintNotification(event));
      return emitAll(emitted);
    },
    reset() {
      sentKeys.clear();
      previousAuditionIds.clear();
      previousSprint = null;
    },
  };
}
