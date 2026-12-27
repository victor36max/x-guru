import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type StageTier, auditStrangerPosts, calculateMedian } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import {
  formatLastSyncTimestamp,
  formatSfRatioLabel,
  formatSyncFailureMessage,
} from "../../components/onboarding-gate-helpers";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  SKELETON_ENAMEL,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type ProfileResponseDto,
  type ProfileSyncStatsDto,
  STAGE_METADATA,
  type StageMetadata,
  type TodayRecentPostDto,
  formatHandle,
  formatPlanLabel,
  queryKeys,
  syncXApiProfile,
  useAskAgent,
} from "../../lib";

interface TodayStageMissionCardProps {
  readonly profileData: ProfileResponseDto | undefined;
  readonly stageTier: StageTier;
  readonly recentPosts: readonly TodayRecentPostDto[];
  readonly isLoading: boolean;
}

function MissionMetricTile({
  label,
  value,
  subtext,
  testId,
}: {
  readonly label: string;
  readonly value: string;
  readonly subtext: string;
  readonly testId?: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3" data-testid={testId}>
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        {label}
      </p>
      <p className="tnum mt-1 text-[18px] font-bold text-[#f8fafc]">{value}</p>
      <p className="tnum mt-0.5 text-[11px] text-[#94a3b8]">{subtext}</p>
    </div>
  );
}

function computeClientFallbackStats(recentPosts: readonly TodayRecentPostDto[]) {
  const sf = auditStrangerPosts(recentPosts.slice(0, 10).map((post) => post.bodyPreview));
  const rollingMedianViews = calculateMedian(recentPosts.slice(0, 30).map((post) => post.views));
  return {
    rollingMedianViews,
    sfAudit: {
      total: sf.total,
      strangerCount: sf.strangerCount,
      friendCount: sf.friendCount,
      strangerRatio: sf.strangerRatio,
    },
  };
}

function useManualProfileSync(handle: string) {
  const queryClient = useQueryClient();
  const [syncFeedback, setSyncFeedback] = useState<{
    readonly tone: "ok" | "error";
    readonly text: string;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const clean = handle.trim().replace(/^@+/u, "");
      if (clean.length === 0) throw new Error("Set your @handle in Settings before syncing.");
      const res = await syncXApiProfile(clean, 20, false, true);
      if (!res.ok || res.data === undefined) throw new Error(formatSyncFailureMessage(res));
      return res.data;
    },
    onSuccess: (data) => {
      setSyncFeedback({
        tone: "ok",
        text: `Synced @${data.profile.username} (${data.profile.followersCount.toLocaleString()} followers, ${String(data.importedPosts.posts.length)} posts).`,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.postsPublished });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setSyncFeedback({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not sync X profile right now.",
      });
    },
  });

  const onSyncNow = useCallback(() => {
    setSyncFeedback(null);
    mutation.mutate();
  }, [mutation]);

  return { onSyncNow, isPending: mutation.isPending, syncFeedback };
}

function StageMissionHeader(p: {
  readonly meta: StageMetadata;
  readonly profile: AccountProfileDto | undefined;
  readonly syncPending: boolean;
  readonly onSyncNow: () => void;
  readonly onAskAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-[70ch] space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1e5bff] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#bfdbfe]"
            data-testid="stage-mission-badge"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#1e5bff]" />
            {p.meta.badge} · {p.meta.title}
          </span>
          <span className="tnum text-[12px] font-semibold text-[#dbe4f5]">
            {formatHandle(p.profile?.handle ?? "")}
          </span>
          <span className="rounded-[4px] border border-[#24345e] bg-[#080e24] px-1.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]">
            {formatPlanLabel(p.profile?.planTier ?? "free")}
          </span>
        </div>
        <h2 className="text-[17px] font-bold leading-[1.3] text-white">{p.meta.missionHeadline}</h2>
        <p className="text-[13px] leading-[1.55] text-[#dbe4f5]">{p.meta.whatWins}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={BTN_SECONDARY}
          data-testid="today-sync-x-btn"
          disabled={p.syncPending}
          onClick={p.onSyncNow}
        >
          {p.syncPending ? "Syncing X…" : "Sync X Now"}
        </Button>
        <Button className={BTN_PRIMARY} data-testid="today-ask-agent-btn" onClick={p.onAskAgent}>
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Ask Agent what to do next</span>
        </Button>
      </div>
    </div>
  );
}

function StageMissionMetrics({
  meta,
  followers,
  stats,
  lastSync,
  xApiEnabled,
}: {
  readonly meta: StageMetadata;
  readonly followers: number;
  readonly stats: {
    readonly rollingMedianViews: number;
    readonly sfAudit: ProfileSyncStatsDto["sfAudit"];
  };
  readonly lastSync: string;
  readonly xApiEnabled: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <MissionMetricTile
        label="Live Followers"
        subtext={meta.followerRange}
        testId="mission-metric-followers"
        value={followers.toLocaleString()}
      />
      <MissionMetricTile
        label="S / F Ratio"
        subtext="Last 10 original posts"
        testId="mission-metric-sf"
        value={formatSfRatioLabel(stats.sfAudit)}
      />
      <MissionMetricTile
        label="Rolling Median Views"
        subtext="Last 30 published posts"
        testId="mission-metric-median"
        value={String(Math.round(stats.rollingMedianViews))}
      />
      <MissionMetricTile
        label="Last X Sync"
        subtext={xApiEnabled ? "Credit-safe read-only" : "X API paused"}
        testId="mission-metric-last-sync"
        value={lastSync}
      />
    </div>
  );
}

function SyncFeedbackBanner({
  feedback,
}: {
  readonly feedback: { readonly tone: "ok" | "error"; readonly text: string } | null;
}) {
  if (feedback === null) return null;
  return (
    <output
      className={
        feedback.tone === "error"
          ? "block rounded-[6px] border border-[#e21d2d] bg-[#080e24] px-3.5 py-2 text-[12px] font-semibold text-[#fcc2c7]"
          : "block rounded-[6px] border border-[#22b14c] bg-[#080e24] px-3.5 py-2 text-[12px] font-semibold text-[#7ede99]"
      }
      data-testid="today-sync-status"
      role={feedback.tone === "error" ? "alert" : "status"}
    >
      {feedback.text}
    </output>
  );
}

function buildStageNextPrompt(meta: StageMetadata, stageTier: StageTier, followerCount: number) {
  return {
    sessionTitle: `${meta.badge} Next Action`,
    context: { workspace: "today" as const, extra: { stageTier, followerCount } },
    prompt: `I am at ${meta.badge} (${meta.title}) with ${String(followerCount)} followers. Inspect my live synced profile, 3 topics, recent posts, and Story Bank using xguru_status and xguru_today, then recommend the single highest-leverage action to execute right now.`,
  };
}

export function TodayStageMissionCard(p: TodayStageMissionCardProps) {
  const { askAgent } = useAskAgent();
  const profile = p.profileData?.profile;
  const meta = STAGE_METADATA[p.stageTier];
  const sync = useManualProfileSync(profile?.handle ?? "");
  const stats = useMemo(
    () => p.profileData?.syncStats ?? computeClientFallbackStats(p.recentPosts),
    [p.profileData?.syncStats, p.recentPosts],
  );
  const handleAskWhatNext = useCallback(() => {
    askAgent(buildStageNextPrompt(meta, p.stageTier, profile?.followerCount ?? 0));
  }, [askAgent, meta, p.stageTier, profile?.followerCount]);
  if (p.isLoading && profile === undefined) {
    return (
      <section className={`${ENAMEL_CARD} space-y-3 p-5`} data-testid="stage-mission-card-loading">
        <div className={`h-6 w-72 ${SKELETON_ENAMEL}`} />
        <div className={`h-20 w-full ${SKELETON_ENAMEL}`} />
      </section>
    );
  }
  return (
    <section
      aria-label="Live X Snapshot and Stage Mission"
      className={`${ENAMEL_CARD} space-y-4 p-5`}
      data-testid="stage-mission-card"
    >
      <StageMissionHeader
        meta={meta}
        onAskAgent={handleAskWhatNext}
        onSyncNow={sync.onSyncNow}
        profile={profile}
        syncPending={sync.isPending}
      />
      <StageMissionMetrics
        followers={profile?.followerCount ?? 0}
        lastSync={formatLastSyncTimestamp(p.profileData?.lastXSyncAt ?? profile?.lastXSyncAt)}
        meta={meta}
        stats={stats}
        xApiEnabled={profile?.xApiEnabled !== false}
      />
      <SyncFeedbackBanner feedback={sync.syncFeedback} />
    </section>
  );
}
