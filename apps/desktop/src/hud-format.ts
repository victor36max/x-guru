import { REPLY_CAP_HARD_LIMIT } from "@x-guru/core";
import type {
  ActiveSprintTimerState,
  DesktopAuditionItem,
  DesktopLiveState,
  DesktopWorkspaceRoute,
} from "./types.js";

export interface TrayMenuAction {
  readonly type: "separator" | "label" | "action";
  readonly id?: string;
  readonly label?: string;
  readonly enabled?: boolean;
  readonly accelerator?: string;
  readonly route?: DesktopWorkspaceRoute;
  readonly sprintBlock?: 1 | 2 | 3;
}

export function formatRemainingCompact(remainingMs: number): string {
  const clamped = Math.max(0, remainingMs);
  const totalSeconds = Math.ceil(clamped / 1000);
  if (totalSeconds <= 0) {
    return "0m";
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours)}h${String(minutes).padStart(2, "0")}m`;
  }
  if (minutes > 0) {
    return `${String(minutes)}m${String(seconds).padStart(2, "0")}s`;
  }
  return `${String(seconds)}s`;
}

export function isEligibleAuditionItem(item: DesktopAuditionItem): boolean {
  return item.audition.checks.isOriginal && item.audition.checks.isSmallAccount;
}

export function pickPrimaryAudition(
  auditions: readonly DesktopAuditionItem[],
  nowMs: number,
): { readonly item: DesktopAuditionItem; readonly remainingMs: number } | null {
  let best: { readonly item: DesktopAuditionItem; readonly remainingMs: number } | null = null;
  for (const item of auditions) {
    if (!isEligibleAuditionItem(item)) {
      continue;
    }
    const endsAtMs = Date.parse(item.auditionEndsAt);
    if (Number.isNaN(endsAtMs)) {
      continue;
    }
    const remainingMs = Math.max(0, endsAtMs - nowMs);
    if (remainingMs <= 0) {
      continue;
    }
    if (best === null || remainingMs < best.remainingMs) {
      best = { item, remainingMs };
    }
  }
  return best;
}

export function formatReplyCapBadge(count: number, capStatus: "ok" | "amber" | "friction"): string {
  const base = `${String(count)}/${String(REPLY_CAP_HARD_LIMIT)}`;
  if (capStatus === "friction") {
    return `${base} CAP`;
  }
  if (capStatus === "amber") {
    return `${base} !`;
  }
  return base;
}

/**
 * Computes the compact macOS menu-bar HUD title showing the active 2h Audition
 * countdown (Ch 3), optional active 20-min sprint block (Ch 19), and N/80 Reply Cap (Ch 5).
 */
export function formatMenuBarTitle(
  state: DesktopLiveState | null,
  sprintTimer: ActiveSprintTimerState,
  nowMs: number,
): string {
  if (state === null) {
    return `0/${String(REPLY_CAP_HARD_LIMIT)}`;
  }

  const segments: string[] = [];
  const audition = pickPrimaryAudition(state.snapshot.activeAuditions, nowMs);
  if (audition !== null) {
    segments.push(`2h ${formatRemainingCompact(audition.remainingMs)}`);
  }

  if (sprintTimer.active && sprintTimer.remainingMs > 0) {
    segments.push(
      `B${String(sprintTimer.blockNumber)} ${formatRemainingCompact(sprintTimer.remainingMs)}`,
    );
  }

  const { count, capStatus } = state.snapshot.dailyReplyCap;
  segments.push(formatReplyCapBadge(count, capStatus));

  return segments.join(" · ");
}

export function formatMenuBarTooltip(
  state: DesktopLiveState | null,
  sprintTimer: ActiveSprintTimerState,
  nowMs: number,
): string {
  if (state === null) {
    return "X-Guru — Connecting to local workspace...";
  }

  const lines: string[] = ["X-Guru Operate HUD"];
  const audition = pickPrimaryAudition(state.snapshot.activeAuditions, nowMs);
  if (audition === null) {
    lines.push("2h Audition: No active window");
  } else {
    lines.push(
      `2h Audition: ${formatRemainingCompact(audition.remainingMs)} left · ${String(audition.item.views)}/200 views`,
    );
  }

  const { count, capStatus } = state.snapshot.dailyReplyCap;
  const capLabel =
    capStatus === "friction" ? "Friction lock" : capStatus === "amber" ? "Approaching cap" : "Safe";
  lines.push(`Replies today: ${String(count)}/${String(REPLY_CAP_HARD_LIMIT)} (${capLabel})`);

  if (sprintTimer.active && sprintTimer.remainingMs > 0) {
    lines.push(
      `Sprint Block ${String(sprintTimer.blockNumber)}: ${formatRemainingCompact(sprintTimer.remainingMs)} remaining`,
    );
  }

  if (state.snapshot.breakoutAlerts.length > 0) {
    lines.push(`V2 Breakout: ${String(state.snapshot.breakoutAlerts.length)} post(s) >= 5x median`);
  }

  lines.push(state.snapshot.xApiEnabled ? "X API: ON (Manual Sync)" : "X API: OFF (Local Mode)");
  return lines.join("\n");
}

function buildSprintMenuItems(sprintTimer: ActiveSprintTimerState): TrayMenuAction[] {
  if (sprintTimer.active) {
    return [
      {
        type: "action",
        id: "sprint-stop",
        label: `Stop 20m Block ${String(sprintTimer.blockNumber)} (${formatRemainingCompact(sprintTimer.remainingMs)} left)`,
      },
    ];
  }
  return [
    {
      type: "action",
      id: "sprint-start-1",
      label: "Start 20m Sprint — Block 1 (Morning)",
      sprintBlock: 1,
    },
    {
      type: "action",
      id: "sprint-start-2",
      label: "Start 20m Sprint — Block 2 (Lunch)",
      sprintBlock: 2,
    },
    {
      type: "action",
      id: "sprint-start-3",
      label: "Start 20m Sprint — Block 3 (Evening)",
      sprintBlock: 3,
    },
  ];
}

const WORKSPACE_MENU_ITEMS: readonly TrayMenuAction[] = [
  { type: "separator" },
  { type: "action", id: "nav-today", label: "Open Today", route: "/" },
  { type: "action", id: "nav-studio", label: "Open Studio", route: "/studio" },
  { type: "action", id: "nav-radar", label: "Open Radar & Rooms", route: "/radar" },
  { type: "action", id: "nav-vault", label: "Open Vault", route: "/vault" },
  { type: "action", id: "nav-lab", label: "Open Lab", route: "/lab" },
  { type: "action", id: "nav-settings", label: "Settings", route: "/settings" },
  { type: "separator" },
  { type: "action", id: "quit", label: "Quit X-Guru", accelerator: "CommandOrControl+Q" },
];

export function buildTrayMenuModel(
  state: DesktopLiveState | null,
  sprintTimer: ActiveSprintTimerState,
  nowMs: number,
): readonly TrayMenuAction[] {
  const audition =
    state === null ? null : pickPrimaryAudition(state.snapshot.activeAuditions, nowMs);
  const replyCount = state?.snapshot.dailyReplyCap.count ?? 0;
  const xApiLabel =
    state?.snapshot.xApiEnabled === true ? "X API: ON (Manual Sync)" : "X API: OFF (Local Mode)";
  const auditionLabel =
    audition === null
      ? "2h Audition: Idle"
      : `2h Audition: ${formatRemainingCompact(audition.remainingMs)} (${String(audition.item.views)}/200 views)`;

  return [
    { type: "label", label: auditionLabel, enabled: false },
    {
      type: "label",
      label: `Replies: ${String(replyCount)} / ${String(REPLY_CAP_HARD_LIMIT)}`,
      enabled: false,
    },
    { type: "label", label: xApiLabel, enabled: false },
    { type: "separator" },
    {
      type: "action",
      id: "ask-agent",
      label: "Ask Agent (⌘J)",
      accelerator: "CommandOrControl+J",
    },
    {
      type: "action",
      id: "quick-capture",
      label: "Quick Capture (Tomorrow / Story Bank)",
      accelerator: "CommandOrControl+Shift+X",
    },
    { type: "separator" },
    ...buildSprintMenuItems(sprintTimer),
    ...WORKSPACE_MENU_ITEMS,
  ];
}
