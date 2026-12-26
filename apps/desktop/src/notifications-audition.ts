import { isEligibleAuditionItem } from "./hud-format.js";
import type { DesktopAuditionItem, DesktopLiveState, DesktopNotificationPayload } from "./types.js";

const ONE_HOUR_MS = 60 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const AUDITION_VIEW_TARGET = 200;

export function pushUniqueNotification(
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

function evaluateSingleAudition(
  item: DesktopAuditionItem,
  remainingMs: number,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
): void {
  const preview = item.bodyPreview.trim() || "Your original post";

  if (item.views >= AUDITION_VIEW_TARGET) {
    pushUniqueNotification(sentKeys, emitted, {
      id: `audition:cleared:${item.postId}`,
      category: "audition_checkpoint",
      title: "200-View Audition Door Cleared",
      body: `"${preview.slice(0, 60)}" reached ${String(item.views)} views. Stay present to answer replies.`,
      route: "/",
    });
  }

  if (remainingMs > FIFTEEN_MINUTES_MS && remainingMs <= ONE_HOUR_MS) {
    pushUniqueNotification(sentKeys, emitted, {
      id: `audition:halfway:${item.postId}`,
      category: "audition_checkpoint",
      title: "2h Audition Checkpoint — 60m Left",
      body: `${String(item.views)}/200 views so far. Answer early replies with short follow-up questions.`,
      route: "/",
    });
  }

  if (remainingMs > 0 && remainingMs <= FIFTEEN_MINUTES_MS) {
    pushUniqueNotification(sentKeys, emitted, {
      id: `audition:final15:${item.postId}`,
      category: "audition_checkpoint",
      title: "2h Audition Closing — 15m Left",
      body: `${String(item.views)}/200 views. Wrap up remaining replies before the audition window closes.`,
      route: "/",
    });
  }

  if (remainingMs === 0) {
    pushUniqueNotification(sentKeys, emitted, {
      id: `audition:ended:${item.postId}`,
      category: "audition_checkpoint",
      title: "2h Audition Window Complete",
      body: `Log final 2h metrics for "${preview.slice(0, 60)}" and check for >=5x V2 breakout.`,
      route: "/",
    });
  }
}

export function evaluateAuditionCheckpoints(
  state: DesktopLiveState,
  nowMs: number,
  sentKeys: Set<string>,
  emitted: DesktopNotificationPayload[],
  previousAuditionIds: Set<string>,
): void {
  const currentActiveIds = new Set<string>();

  for (const item of state.snapshot.activeAuditions) {
    if (!isEligibleAuditionItem(item)) {
      continue;
    }
    const endsAtMs = Date.parse(item.auditionEndsAt);
    if (Number.isNaN(endsAtMs)) {
      continue;
    }
    const remainingMs = Math.max(0, endsAtMs - nowMs);
    if (remainingMs > 0) {
      currentActiveIds.add(item.postId);
    }
    evaluateSingleAudition(item, remainingMs, sentKeys, emitted);
  }

  for (const prevId of previousAuditionIds) {
    if (!currentActiveIds.has(prevId)) {
      pushUniqueNotification(sentKeys, emitted, {
        id: `audition:ended:${prevId}`,
        category: "audition_checkpoint",
        title: "2h Audition Window Complete",
        body: "Your 2-hour audition window closed. Log your 5-minute snapshot or inspect Lab.",
        route: "/",
      });
    }
  }

  previousAuditionIds.clear();
  for (const activeId of currentActiveIds) {
    previousAuditionIds.add(activeId);
  }
}
