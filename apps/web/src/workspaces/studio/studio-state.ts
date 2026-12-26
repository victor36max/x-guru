import {
  type AvailabilityWindow,
  type HookArchetypeId,
  type PostKind,
  type PostShape,
  evaluateSelfCompetitionSpacing,
} from "@x-guru/core";
import type { HookCandidateDto, PostDto } from "../../lib";

export type StudioTabId =
  | "composer"
  | "hooks"
  | "intro"
  | "list_cleaner"
  | "visual_canvas"
  | "story_series"
  | "v2_studio"
  | "multiplier"
  | "queue";

export interface HookSlotDraft {
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly text: string;
  readonly archetype: HookArchetypeId | null;
  readonly selected: boolean;
}

export interface StudioDraftState {
  readonly postId: string | null;
  readonly kind: PostKind;
  readonly shape: PostShape | null;
  readonly topicPillarId: string | null;
  readonly storyId: string | null;
  readonly starterId: string | null;
  readonly hookArchetype: HookArchetypeId | null;
  readonly parentPostId: string | null;
  readonly seriesName: string | null;
  readonly seriesPart: number | null;
  readonly rawDraft: string;
  readonly body: string;
  readonly replyText: string;
  readonly replyIsSplitLink: boolean;
  readonly deliberateOmission: string;
  readonly sendabilityWho: string;
  readonly sendabilityWhy: string;
  readonly numericQaVerified: boolean;
  readonly hooks: readonly HookSlotDraft[];
}

export const EMPTY_HOOK_SLOTS: readonly HookSlotDraft[] = [
  { slot: 1, text: "", archetype: null, selected: false },
  { slot: 2, text: "", archetype: null, selected: false },
  { slot: 3, text: "", archetype: null, selected: false },
  { slot: 4, text: "", archetype: null, selected: false },
  { slot: 5, text: "", archetype: null, selected: false },
];

export function buildEmptyDraft(): StudioDraftState {
  return {
    postId: null,
    kind: "original",
    shape: null,
    topicPillarId: null,
    storyId: null,
    starterId: null,
    hookArchetype: null,
    parentPostId: null,
    seriesName: null,
    seriesPart: null,
    rawDraft: "",
    body: "",
    replyText: "",
    replyIsSplitLink: false,
    deliberateOmission: "",
    sendabilityWho: "",
    sendabilityWhy: "",
    numericQaVerified: false,
    hooks: EMPTY_HOOK_SLOTS,
  };
}

export function normalizeHookSlots(
  existing: readonly HookCandidateDto[] | undefined,
): readonly HookSlotDraft[] {
  const bySlot = new Map<number, HookCandidateDto>();
  for (const item of existing ?? []) {
    bySlot.set(item.slot, item);
  }
  return ([1, 2, 3, 4, 5] as const).map((slot) => {
    const match = bySlot.get(slot);
    return {
      slot,
      text: match?.text ?? "",
      archetype: match?.archetype ?? null,
      selected: match?.selected === true,
    };
  });
}

export function draftFromPost(
  post: PostDto,
  hooks?: readonly HookCandidateDto[],
): StudioDraftState {
  const hasSplit = post.splitLinkReply !== null && post.splitLinkReply.trim().length > 0;
  return {
    postId: post.id,
    kind: post.kind,
    shape: post.shape,
    topicPillarId: post.topicPillarId,
    storyId: post.storyId,
    starterId: post.starterId,
    hookArchetype: post.hookArchetype,
    parentPostId: post.parentPostId,
    seriesName: post.seriesName ?? null,
    seriesPart: post.seriesPart ?? null,
    rawDraft: post.rawDraft,
    body: post.body,
    replyText: hasSplit ? (post.splitLinkReply ?? "") : (post.seededFirstComment ?? ""),
    replyIsSplitLink: hasSplit,
    deliberateOmission: post.deliberateOmission ?? "",
    sendabilityWho: post.sendabilityWho ?? "",
    sendabilityWhy: post.sendabilityWhy ?? "",
    numericQaVerified: post.numericQaVerified,
    hooks: normalizeHookSlots(hooks),
  };
}

export function extractFirstTwoLines(body: string): {
  readonly line1: string;
  readonly line2: string;
} {
  const lines = body
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return {
    line1: lines[0] ?? "",
    line2: lines[1] ?? "",
  };
}

export function replaceFirstLine(body: string, nextFirstLine: string): string {
  const cleanFirst = nextFirstLine.trim();
  const trimmedBody = body.trim();
  if (trimmedBody.length === 0) {
    return cleanFirst;
  }
  const rawLines = body.split(/\r?\n/u);
  const firstNonEmptyIdx = rawLines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIdx === -1) {
    return cleanFirst;
  }
  const updated = [...rawLines];
  updated[firstNonEmptyIdx] = cleanFirst;
  return updated.join("\n");
}

export function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function buildIntentTweetUrl(text: string): string {
  const params = new URLSearchParams();
  const trimmed = text.trim();
  if (trimmed.length > 0) {
    params.set("text", trimmed);
  }
  const query = params.toString();
  return query.length > 0 ? `https://x.com/intent/tweet?${query}` : "https://x.com/intent/tweet";
}

export interface WindowScheduleOption {
  readonly id: string;
  readonly label: string;
  readonly iso: string;
  readonly timestampMs: number;
  readonly displayTime: string;
}

export function buildAvailabilitySlotOptions(
  windows: readonly AvailabilityWindow[],
  nowMs: number,
): readonly WindowScheduleOption[] {
  const source: readonly AvailabilityWindow[] =
    windows.length > 0
      ? windows
      : [
          { label: "Morning 2h Window", startTime: "08:00", durationMinutes: 120 },
          { label: "Lunch 2h Window", startTime: "12:30", durationMinutes: 120 },
          { label: "Evening 2h Window", startTime: "19:00", durationMinutes: 120 },
        ];

  const base = new Date(nowMs);
  const options: WindowScheduleOption[] = [];

  for (let dayOffset = 0; dayOffset < 2; dayOffset += 1) {
    for (const win of source) {
      const [hRaw, mRaw] = win.startTime.split(":");
      const hours = Number(hRaw ?? "8");
      const minutes = Number(mRaw ?? "0");
      if (Number.isNaN(hours) || Number.isNaN(minutes)) {
        continue;
      }
      const candidate = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() + dayOffset,
        hours,
        minutes,
        0,
        0,
      );
      if (candidate.getTime() <= nowMs + 60_000) {
        continue;
      }
      const dayLabel = dayOffset === 0 ? "Today" : "Tomorrow";
      options.push({
        id: `${String(dayOffset)}-${win.label}-${win.startTime}`,
        label: `${dayLabel} · ${win.label} (${win.startTime}, ${String(win.durationMinutes)}m free)`,
        iso: candidate.toISOString(),
        timestampMs: candidate.getTime(),
        displayTime: `${dayLabel} ${win.startTime}`,
      });
    }
  }

  return options.slice(0, 6);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function buildSpacingSlotMap(
  orderedQueued: readonly PostDto[],
  recentPublishedPosts: readonly PostDto[],
) {
  const entries = [
    ...recentPublishedPosts.map((item) => ({
      kind: "published" as const,
      id: item.id,
      ts: Date.parse(item.publishedAt ?? item.createdAt),
    })),
    ...orderedQueued.map((item) => ({
      kind: "queued" as const,
      id: item.id,
      ts: Date.parse(item.scheduledFor ?? item.createdAt),
    })),
  ]
    .filter((entry) => !Number.isNaN(entry.ts))
    .toSorted((a, b) => a.ts - b.ts);
  const spacing = evaluateSelfCompetitionSpacing(entries.map((entry) => entry.ts));
  const slotByPostId = new Map<string, { readonly percent: number; readonly slot: number }>();
  for (let idx = 0; idx < entries.length; idx += 1) {
    const entry = entries[idx];
    const slot = spacing.slots[idx];
    if (entry?.kind === "queued" && slot !== undefined) {
      slotByPostId.set(entry.id, { percent: slot.effectiveScorePercent, slot: slot.slotInWindow });
    }
  }
  return { spacing, slotByPostId };
}
