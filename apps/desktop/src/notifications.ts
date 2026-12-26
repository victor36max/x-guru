import { evaluateAuditionCheckpoints } from "./notifications-audition.js";
import type { DesktopLiveState, DesktopNotificationPayload, SprintBlockSnapshot } from "./types.js";

export type NotificationDispatcher = (notification: DesktopNotificationPayload) => void;

export interface DesktopNotificationEngine {
  evaluateState(state: DesktopLiveState, nowMs: number): readonly DesktopNotificationPayload[];
  notifySprintBlockComplete(event: {
    readonly sprintDate: string;
    readonly blockNumber: 1 | 2 | 3;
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

function pushUnique(
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
  payload: DesktopNotificationPayload,
): void {
  if (sentKeys.has(payload.id)) {
    return;
  }
  sentKeys.add(payload.id);
  emitted.push(payload);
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
    pushUnique(sentKeys, emitted, {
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
    pushUnique(sentKeys, emitted, {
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
  if (!prev.block1Completed && next.block1Completed && !next.block2Completed) {
    pushUnique(sentKeys, emitted, {
      id: `sprint:transition:${next.sprintDate}:1`,
      category: "sprint_transition",
      title: "20-Min Sprint Block 1 Complete",
      body: "Morning block locked in. Next up at lunch: Block 2 (20/20/20 cadence).",
      route: "/",
    });
  }
  if (!prev.block2Completed && next.block2Completed && !next.block3Completed) {
    pushUnique(sentKeys, emitted, {
      id: `sprint:transition:${next.sprintDate}:2`,
      category: "sprint_transition",
      title: "20-Min Sprint Block 2 Complete",
      body: "Lunch block locked in. One final 20-minute evening block remains.",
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
  if (nextSprint === null) {
    return;
  }
  const sameDayPrev =
    prevSprint !== null && prevSprint.sprintDate === nextSprint.sprintDate ? prevSprint : null;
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

  if (allDone && !wasAllDone) {
    pushUnique(sentKeys, emitted, {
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
  const nextBlock = event.blockNumber < 3 ? event.blockNumber + 1 : 3;
  return {
    id: `sprint:transition:${event.sprintDate}:${String(event.blockNumber)}`,
    category: "sprint_transition",
    title: `20-Min Sprint Block ${String(event.blockNumber)} Complete`,
    body: `20 minutes elapsed. Step back and return for Block ${String(nextBlock)} (20/20/20 cadence).`,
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
      pushUnique(sentKeys, emitted, buildLocalSprintNotification(event));
      return emitAll(emitted);
    },
    reset() {
      sentKeys.clear();
      previousAuditionIds.clear();
      previousSprint = null;
    },
  };
}
