import { type AvailabilityWindow, evaluateSelfCompetitionSpacing } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CopyIcon,
  ENAMEL_CARD,
  ExternalLinkIcon,
  PORCELAIN_CARD,
  TrashIcon,
} from "../../components/ui";
import type { PostDto } from "../../lib";
import { buildIntentTweetUrl, copyTextToClipboard } from "./studio-state";

const DECAY_STEPS = [
  { slot: "Post #1", pct: "100%", tone: "border-[#22b14c] bg-[#ecfdf1] text-[#125c28]" },
  { slot: "Post #2", pct: "63%", tone: "border-[#b45309] bg-[#fffbeb] text-[#92400e]" },
  { slot: "Post #3", pct: "44%", tone: "border-[#b45309] bg-[#fffbeb] text-[#92400e]" },
  { slot: "Post #4+", pct: "25%", tone: "border-[#e21d2d] bg-[#fef2f2] text-[#b31623]" },
] as const;

function decayBadgeClass(percent: number): string {
  if (percent >= 100) {
    return "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]";
  }
  if (percent >= 63) {
    return "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-bold text-[#92400e]";
  }
  return "tnum rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]";
}

interface QueuedPostActionsProps {
  readonly firstLine: string;
  readonly copied: boolean;
  readonly intentUrl: string;
  readonly onCopy: () => void;
  readonly onLoad: () => void;
  readonly onTrash: () => void;
}

function QueuedPostActions(p: QueuedPostActionsProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopy}>
        <CopyIcon className="h-3.5 w-3.5" />
        <span>{p.copied ? "Copied" : "Copy"}</span>
      </Button>
      <a className={BTN_PRIMARY} href={p.intentUrl} rel="noopener noreferrer" target="_blank">
        <span>Open x.com/intent</span>
        <ExternalLinkIcon className="h-3.5 w-3.5" />
      </a>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onLoad}>
        Open in Composer
      </Button>
      <Button
        aria-label={`Remove queued post ${p.firstLine}`}
        className={BTN_DANGER_PORCELAIN}
        onClick={p.onTrash}
      >
        <TrashIcon className="h-3.5 w-3.5" />
        <span>Remove</span>
      </Button>
    </div>
  );
}

interface QueuedPostRowProps {
  readonly post: PostDto;
  readonly effectivePercent: number;
  readonly slotInWindow: number;
  readonly onLoadAndShip: (post: PostDto) => void;
  readonly onTrash: (postId: string) => void;
}

function QueuedPostRow(p: QueuedPostRowProps) {
  const [copied, setCopied] = useState(false);
  const firstLine = p.post.body.trim().split("\n")[0] ?? "(Queued post)";
  const replyPreview = p.post.splitLinkReply ?? p.post.seededFirstComment;

  const handleCopy = useCallback(() => {
    void (async () => {
      if (await copyTextToClipboard(p.post.body)) {
        setCopied(true);
      }
    })();
  }, [p.post.body]);
  const handleLoad = useCallback(() => {
    p.onLoadAndShip(p.post);
  }, [p]);
  const handleTrash = useCallback(() => {
    p.onTrash(p.post.id);
  }, [p]);

  return (
    <li className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[14px] font-bold text-[#0f172a]">{firstLine}</p>
          <p className="tnum text-[12px] text-[#475569]">
            Scheduled: {p.post.scheduledFor ?? "Window pending"} · Slot #{String(p.slotInWindow)} in
            2h window
          </p>
          {replyPreview === null || replyPreview.trim().length === 0 ? null : (
            <p className="text-[12px] text-[#475569]">Reply #1: {replyPreview}</p>
          )}
        </div>
        <span className={decayBadgeClass(p.effectivePercent)}>
          {String(p.effectivePercent)}% score
        </span>
      </div>
      <QueuedPostActions
        copied={copied}
        firstLine={firstLine}
        intentUrl={buildIntentTweetUrl(p.post.body)}
        onCopy={handleCopy}
        onLoad={handleLoad}
        onTrash={handleTrash}
      />
    </li>
  );
}

interface AvailabilityWindowsCardProps {
  readonly availabilityWindows: readonly AvailabilityWindow[];
  readonly competingCount: number;
  readonly averageScorePct: number;
}

function AvailabilityWindowsCard(p: AvailabilityWindowsCardProps) {
  return (
    <section className={ENAMEL_CARD}>
      <div className="border-b border-[#24345e] px-5 py-4">
        <h3 className="text-[15px] font-bold text-white">
          2-Hour Availability Windows (Zero Fake Heatmaps)
        </h3>
        <p className="mt-0.5 text-[12px] text-[#94a3b8]">
          Schedule strictly when you can answer replies for 2 hours after publishing.
        </p>
      </div>
      <div className="space-y-3 p-4">
        {p.availabilityWindows.length === 0 ? (
          <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[12px] text-[#dbe4f5]">
            Using default 08:00 / 12:30 / 19:00 2-hour slots. Customize your personal availability
            windows in Settings.
          </p>
        ) : (
          <ul className="space-y-2">
            {p.availabilityWindows.map((win) => (
              <li
                key={`${win.label}-${win.startTime}`}
                className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-3.5 py-2.5"
              >
                <p className="text-[13px] font-bold text-white">{win.label}</p>
                <p className="tnum text-[12px] text-[#94a3b8]">
                  Starts {win.startTime} · {String(win.durationMinutes)} minutes free for audition
                  replies
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[12px]">
          <p className="font-semibold text-[#dbe4f5]">Window Spacing Health</p>
          <p className="tnum mt-1 text-[#94a3b8]">
            Competing posts inside same 2h window: {String(p.competingCount)} · Average score:{" "}
            {String(p.averageScorePct)}%
          </p>
        </div>
      </div>
    </section>
  );
}

interface SpacingQueueListProps {
  readonly orderedQueued: readonly PostDto[];
  readonly slotByTs: ReadonlyMap<number, { readonly percent: number; readonly slot: number }>;
  readonly onLoadPost: (post: PostDto) => void;
  readonly onTrashPost: (postId: string) => void;
}

function SpacingQueueList(p: SpacingQueueListProps) {
  if (p.orderedQueued.length === 0) {
    return (
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
        No gated posts waiting in the spacing queue. Pass the 60-second 5-Check Publish Gate in
        Composer to ship immediately or space posts across your 2-hour windows.
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {p.orderedQueued.map((post) => {
        const meta = p.slotByTs.get(Date.parse(post.scheduledFor ?? post.createdAt)) ?? {
          percent: 100,
          slot: 1,
        };
        return (
          <QueuedPostRow
            key={post.id}
            effectivePercent={meta.percent}
            onLoadAndShip={p.onLoadPost}
            onTrash={p.onTrashPost}
            post={post}
            slotInWindow={meta.slot}
          />
        );
      })}
    </ul>
  );
}

function useSpacingQueueSummary(
  queuedPosts: readonly PostDto[],
  recentPublishedPosts: readonly PostDto[],
) {
  const orderedQueued = useMemo(
    () =>
      [...queuedPosts].toSorted(
        (a, b) =>
          Date.parse(a.scheduledFor ?? a.createdAt) - Date.parse(b.scheduledFor ?? b.createdAt),
      ),
    [queuedPosts],
  );
  const spacing = useMemo(() => {
    const ts = [
      ...recentPublishedPosts.map((item) => Date.parse(item.publishedAt ?? item.createdAt)),
      ...orderedQueued.map((item) => Date.parse(item.scheduledFor ?? item.createdAt)),
    ].filter((ms) => !Number.isNaN(ms));
    return evaluateSelfCompetitionSpacing(ts);
  }, [orderedQueued, recentPublishedPosts]);
  const slotByTs = useMemo(() => {
    const map = new Map<number, { readonly percent: number; readonly slot: number }>();
    for (const s of spacing.slots) {
      map.set(s.publishedAtMs, { percent: s.effectiveScorePercent, slot: s.slotInWindow });
    }
    return map;
  }, [spacing.slots]);
  return { orderedQueued, spacing, slotByTs };
}

export interface StudioSpacingQueueSectionProps {
  readonly queuedPosts: readonly PostDto[];
  readonly recentPublishedPosts: readonly PostDto[];
  readonly availabilityWindows: readonly AvailabilityWindow[];
  readonly onLoadPost: (post: PostDto) => void;
  readonly onTrashPost: (postId: string) => void;
}

export function StudioSpacingQueueSection(p: StudioSpacingQueueSectionProps) {
  const { orderedQueued, spacing, slotByTs } = useSpacingQueueSummary(
    p.queuedPosts,
    p.recentPublishedPosts,
  );
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <section className={PORCELAIN_CARD} data-testid="spacing-queue-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-bold text-[#0f172a]">
              Self-Competition Spacing Queue (Ch 3 &amp; Ch 24)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#475569]">
              Only accepts 5-Check Gate passed posts. Space posts &ge;2 hours apart to avoid 100%
              &rarr; 63% &rarr; 44% &rarr; 25% author decay.
            </p>
          </div>
          <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-3 py-1 text-[12px] font-bold text-[#0f172a]">
            {String(orderedQueued.length)} queued
          </span>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-4 gap-2 text-center" data-testid="decay-preview-strip">
            {DECAY_STEPS.map((step) => (
              <div key={step.slot} className={`rounded-[6px] border p-2.5 ${step.tone}`}>
                <p className="text-[11px] font-semibold">{step.slot}</p>
                <p className="tnum mt-0.5 text-[16px] font-bold">{step.pct}</p>
              </div>
            ))}
          </div>
          <SpacingQueueList
            onLoadPost={p.onLoadPost}
            onTrashPost={p.onTrashPost}
            orderedQueued={orderedQueued}
            slotByTs={slotByTs}
          />
        </div>
      </section>
      <AvailabilityWindowsCard
        availabilityWindows={p.availabilityWindows}
        averageScorePct={Math.round(spacing.averageScoreMultiplier * 100)}
        competingCount={spacing.competingPostsCount}
      />
    </div>
  );
}
