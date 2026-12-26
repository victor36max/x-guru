import type { LiveAuditionItem, LiveSnapshot } from "@x-guru/server";

export type DesktopWorkspaceRoute = "/" | "/studio" | "/radar" | "/vault" | "/lab" | "/settings";

export interface SprintBlockSnapshot {
  readonly sprintDate: string;
  readonly block1Completed: boolean;
  readonly block2Completed: boolean;
  readonly block3Completed: boolean;
  readonly tomorrowLinesCount: number;
  readonly offlineAnchorCompleted: boolean;
}

export interface SpacedQueueReminderItem {
  readonly id: string;
  readonly bodyPreview: string;
  readonly scheduledFor: string;
  readonly gatePassed: boolean;
}

export interface DesktopLiveState {
  readonly snapshot: LiveSnapshot;
  readonly sprint: SprintBlockSnapshot | null;
  readonly offlineAnchor: string;
  readonly spacedQueue: readonly SpacedQueueReminderItem[];
}

export interface ActiveSprintTimerState {
  readonly active: boolean;
  readonly blockNumber: 1 | 2 | 3;
  readonly endsAtMs: number | null;
  readonly remainingMs: number;
  readonly completedBlocks: readonly (1 | 2 | 3)[];
}

export interface DesktopNotificationPayload {
  readonly id: string;
  readonly category:
    | "sprint_transition"
    | "audition_checkpoint"
    | "v2_breakout"
    | "spaced_queue_reminder"
    | "offline_anchor";
  readonly title: string;
  readonly body: string;
  readonly route: DesktopWorkspaceRoute;
}

export type QuickCaptureTarget = "tomorrow_line" | "story_bank";

export interface QuickCaptureTomorrowLinePayload {
  readonly target: "tomorrow_line";
  readonly line: string;
}

export interface QuickCaptureStoryPayload {
  readonly target: "story_bank";
  readonly title: string;
  readonly rawNote: string;
  readonly sharpDetail: string;
  readonly onlyIKnowFact: string;
}

export type QuickCaptureSubmitPayload = QuickCaptureTomorrowLinePayload | QuickCaptureStoryPayload;

export interface QuickCaptureResult {
  readonly ok: boolean;
  readonly target: QuickCaptureTarget;
  readonly message: string;
  readonly tomorrowLinesCount?: number;
  readonly storyId?: string;
}

export interface QuickCaptureContext {
  readonly tomorrowLinesCount: number;
  readonly dailyReplyCount: number;
  readonly xApiEnabled: boolean;
  readonly activeAuditionCount: number;
}

export type DesktopAuditionItem = LiveAuditionItem;
export type DesktopLiveSnapshot = LiveSnapshot;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
