import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { AUDITION_MAX_HOME_VIEWS } from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  SKELETON_ENAMEL,
  SparkleAgentIcon,
} from "../../components/ui";
import { type LiveAuditionItemDto, buildAuditionHudAgentPrompt, useAskAgent } from "../../lib";
import {
  AuditionMetricsTiles,
  AuditionViewsUpdateForm,
  type ConcurrentAuditionEntry,
  ConcurrentAuditionSwitcher,
  DECAY_CHAIN,
  EligibilityChip,
  computeAuditionDecayEntries,
} from "./today-audition-parts";

interface ActiveAuditionBodyProps {
  readonly item: LiveAuditionItemDto;
  readonly entries: readonly ConcurrentAuditionEntry[];
  readonly onSelectPost: (next: string | null) => void;
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onUpdateViews: (postId: string, views: number) => void;
}

function AuditionProgressBar({
  views,
  graduated,
}: {
  readonly views: number;
  readonly graduated: boolean;
}) {
  const clampedViews = Math.min(AUDITION_MAX_HOME_VIEWS, Math.max(0, views));
  const barClass = graduated
    ? "h-full rounded-full bg-[#22b14c] transition-[width] duration-200"
    : "h-full rounded-full bg-[#1e5bff] transition-[width] duration-200";
  const getValueLabel = useCallback(
    (_value: number | null, details: { readonly max: number; readonly formatted: string }) =>
      `${String(views)} of ${String(details.max)} audition views, ${details.formatted}`,
    [views],
  );
  return (
    <Progress
      className="space-y-1.5"
      getValueLabel={getValueLabel}
      max={AUDITION_MAX_HOME_VIEWS}
      value={clampedViews}
    >
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <ProgressLabel className="font-semibold text-[#dbe4f5]">
          200-View Audition Door
        </ProgressLabel>
        <ProgressValue className="tnum font-bold text-[#f8fafc]">
          {String(views)} / {String(AUDITION_MAX_HOME_VIEWS)} views
        </ProgressValue>
      </div>
      <ProgressTrack className="h-2.5 w-full overflow-hidden rounded-full bg-[#080e24]">
        <ProgressIndicator className={barClass} />
      </ProgressTrack>
    </Progress>
  );
}

function ActiveAuditionBody(p: ActiveAuditionBodyProps) {
  const remainingMs = Math.max(0, Date.parse(p.item.auditionEndsAt) - p.nowMs);
  const graduated = p.item.views >= AUDITION_MAX_HOME_VIEWS;
  return (
    <div className="mt-3 space-y-3">
      <ConcurrentAuditionSwitcher
        entries={p.entries}
        onSelectPost={p.onSelectPost}
        selectedPostId={p.item.postId}
      />
      <AuditionMetricsTiles graduated={graduated} item={p.item} remainingMs={remainingMs} />
      <AuditionProgressBar graduated={graduated} views={p.item.views} />
      <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[13px] leading-[1.45] text-[#dbe4f5]">
        &ldquo;{p.item.bodyPreview}&rdquo;
      </p>
      <div className="flex flex-wrap gap-1.5">
        <EligibilityChip label="Original" passed={p.item.audition.checks.isOriginal} />
        <EligibilityChip label="<=50K" passed={p.item.audition.checks.isSmallAccount} />
        <EligibilityChip label="<2h" passed={p.item.audition.checks.isWithinWindow} />
        <EligibilityChip label="<200 views" passed={p.item.audition.checks.isUnderViewCap} />
      </div>
      <AuditionViewsUpdateForm
        key={p.item.postId}
        currentViews={p.item.views}
        isPending={p.isPending}
        onUpdateViews={p.onUpdateViews}
        postId={p.item.postId}
      />
    </div>
  );
}

function IdleAuditionEmptyState() {
  return (
    <div className="mt-3 space-y-3 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5">
      <p className="text-[13px] leading-[1.5] text-[#dbe4f5]">
        Original posts from accounts &lt;=50K followers get a 2-hour, 200-view Home Feed audition
        (~pos #16). Space posts by 2h to avoid {DECAY_CHAIN} self-competition decay.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Link className={BTN_PRIMARY} to="/studio">
          <span>Draft Original Post</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
        <Link className={BTN_SECONDARY} to="/settings">
          2h Windows
        </Link>
      </div>
    </div>
  );
}

export interface AuditionHudCardProps {
  readonly activeAuditions: readonly LiveAuditionItemDto[];
  readonly nowMs: number;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onUpdateViews: (postId: string, views: number) => void;
}

function AuditionHudContent({
  isLoading,
  selectedItem,
  entries,
  nowMs,
  isPending,
  onSelectPost,
  onUpdateViews,
}: {
  readonly isLoading: boolean;
  readonly selectedItem: LiveAuditionItemDto | undefined;
  readonly entries: readonly ConcurrentAuditionEntry[];
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onSelectPost: (next: string | null) => void;
  readonly onUpdateViews: (postId: string, views: number) => void;
}) {
  if (isLoading) {
    return (
      <div className="mt-3 space-y-2.5">
        <div className={`h-20 w-full ${SKELETON_ENAMEL}`} />
        <div className={`h-6 w-full ${SKELETON_ENAMEL}`} />
      </div>
    );
  }
  if (selectedItem === undefined) {
    return <IdleAuditionEmptyState />;
  }
  return (
    <ActiveAuditionBody
      entries={entries}
      isPending={isPending}
      item={selectedItem}
      nowMs={nowMs}
      onSelectPost={onSelectPost}
      onUpdateViews={onUpdateViews}
    />
  );
}

function resolveAuditionPill(count: number) {
  if (count === 0) {
    return {
      label: "Idle",
      cls: "rounded-full border border-[#24345e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]",
    };
  }
  return {
    label: count > 1 ? `${String(count)} Open` : "Window Open",
    cls: "tnum rounded-full border border-[#1e5bff] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#bfdbfe]",
  };
}

function AuditionHudHeader({
  pill,
  onAskAgent,
}: {
  readonly pill: { readonly label: string; readonly cls: string };
  readonly onAskAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[15px] font-bold text-[#f8fafc]">2-Hour Audition HUD</h2>
      <div className="flex items-center gap-2">
        <span className={pill.cls}>{pill.label}</span>
        <Button
          className="inline-flex items-center gap-1 rounded-[4px] border border-[#24345e] bg-[#080e24] px-2 py-1 text-[11px] font-semibold text-[#dbe4f5] hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          data-testid="audition-hud-ask-agent-btn"
          onClick={onAskAgent}
        >
          <SparkleAgentIcon className="h-3 w-3" />
          <span>Ask Agent</span>
        </Button>
      </div>
    </div>
  );
}

export function AuditionHudCard(p: AuditionHudCardProps) {
  const { askAgent } = useAskAgent();
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const entries = useMemo(
    () => computeAuditionDecayEntries(p.activeAuditions),
    [p.activeAuditions],
  );
  const selectedItem =
    p.activeAuditions.find((item) => item.postId === selectedPostId) ?? p.activeAuditions[0];
  const onSelectPost = useCallback((next: string | null) => {
    if (next !== null) setSelectedPostId(next);
  }, []);
  const handleAskAuditionAgent = useCallback(() => {
    askAgent(
      buildAuditionHudAgentPrompt({
        postId: selectedItem?.postId,
        bodyPreview: selectedItem?.bodyPreview,
        views: selectedItem?.views ?? 0,
        activeAuditionCount: p.activeAuditions.length,
      }),
    );
  }, [askAgent, p.activeAuditions.length, selectedItem]);

  return (
    <section
      aria-label="Live 2-Hour Audition Timer"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="audition-hud-card"
    >
      <AuditionHudHeader
        onAskAgent={handleAskAuditionAgent}
        pill={resolveAuditionPill(p.activeAuditions.length)}
      />
      {p.errorMessage === null ? null : (
        <p className="mt-2 text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {p.errorMessage}
        </p>
      )}
      <AuditionHudContent
        entries={entries}
        isLoading={p.isLoading}
        isPending={p.isPending}
        nowMs={p.nowMs}
        onSelectPost={onSelectPost}
        onUpdateViews={p.onUpdateViews}
        selectedItem={selectedItem}
      />
    </section>
  );
}
