import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { useCallback, useState } from "react";
import {
  type LiveAuditionItemDto,
  STAGE_VISIBILITY_MAP,
  fetchProfile,
  fetchXApiStatus,
  formatCountdownMs,
  formatStageTierBadge,
  queryKeys,
  resolveStageTier,
  toggleXApi,
  useAskAgent,
  useLiveEvents,
  useShowAllTools,
} from "../lib";
import { CommandPalette } from "./command-palette";
import { MenuIcon, SWITCH_THUMB, SWITCH_TRACK, SparkleAgentIcon } from "./ui";

function AuditionPill({
  activeAudition,
  nowMs,
}: {
  readonly activeAudition: LiveAuditionItemDto | undefined;
  readonly nowMs: number;
}) {
  if (activeAudition === undefined) {
    return (
      <span
        className="tnum hidden items-center gap-1.5 rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#94a3b8] md:inline-flex"
        data-testid="audition-pill"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#36497a]" />
        2h Audition: Idle
      </span>
    );
  }
  const remainingMs = Math.max(0, Date.parse(activeAudition.auditionEndsAt) - nowMs);
  return (
    <Link
      className="tnum inline-flex items-center gap-1.5 rounded-full border border-[#1e5bff] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#bfdbfe] transition-colors duration-150 hover:bg-[#1d2b57]"
      data-testid="audition-pill"
      to="/"
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#1e5bff]" />
      2h Audition: {formatCountdownMs(remainingMs)} · {String(activeAudition.views)} / 200
    </Link>
  );
}

function ReplyCapPill({
  count,
  capStatus,
}: {
  readonly count: number;
  readonly capStatus: "ok" | "amber" | "friction";
}) {
  const pillClass =
    capStatus === "friction"
      ? "tnum inline-flex items-center gap-1.5 rounded-full border border-[#e21d2d] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#fcc2c7]"
      : capStatus === "amber"
        ? "tnum inline-flex items-center gap-1.5 rounded-full border border-[#ffc20e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#fde07a]"
        : "tnum inline-flex items-center gap-1.5 rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#dbe4f5]";
  const dotClass =
    capStatus === "friction"
      ? "h-2 w-2 rounded-full bg-[#e21d2d]"
      : capStatus === "amber"
        ? "h-2 w-2 rounded-full bg-[#ffc20e]"
        : "h-2 w-2 rounded-full bg-[#22b14c]";

  return (
    <Link className={pillClass} data-testid="reply-cap-pill" to="/radar">
      <span aria-hidden="true" className={dotClass} />
      <span>Replies: {String(count)} / 80</span>
    </Link>
  );
}

function XApiMasterPill({
  xApiEnabled,
  totalCallsToday,
  isPending,
  onToggle,
}: {
  readonly xApiEnabled: boolean;
  readonly totalCallsToday: number;
  readonly isPending: boolean;
  readonly onToggle: (checked: boolean) => void;
}) {
  return (
    <div
      className={
        xApiEnabled
          ? "inline-flex items-center gap-2 rounded-full border border-[#1e5bff] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#dbe4f5]"
          : "inline-flex items-center gap-2 rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#dbe4f5]"
      }
      data-testid="xapi-master-pill"
    >
      <Switch
        aria-label="X API Master Toggle"
        checked={xApiEnabled}
        className={SWITCH_TRACK}
        disabled={isPending}
        onCheckedChange={onToggle}
      >
        <SwitchThumb className={SWITCH_THUMB} />
      </Switch>
      <span className="whitespace-nowrap">
        {xApiEnabled ? "X API ON · Manual Sync" : "X API OFF · Local Mode"}
      </span>
      <span className="tnum hidden text-[#94a3b8] sm:inline">
        {String(totalCallsToday)} {totalCallsToday === 1 ? "call" : "calls"} today
      </span>
    </div>
  );
}

function useXApiToggleControl() {
  const queryClient = useQueryClient();
  const [optimisticXApi, setOptimisticXApi] = useState<boolean | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => toggleXApi(enabled),
    onSuccess: (data) => {
      setOptimisticXApi(null);
      setToggleError(null);
      queryClient.setQueryData(queryKeys.xapiStatus, data.status);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setOptimisticXApi(null);
      setToggleError(err instanceof Error ? err.message : "Could not update X API toggle.");
    },
  });
  const onToggleXApi = useCallback(
    (checked: boolean) => {
      setToggleError(null);
      setOptimisticXApi(checked);
      toggleMutation.mutate(checked);
    },
    [toggleMutation],
  );
  return { optimisticXApi, toggleError, togglePending: toggleMutation.isPending, onToggleXApi };
}

function useTopStripData() {
  const { snapshot, nowMs } = useLiveEvents();
  const toggle = useXApiToggleControl();
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
    retryOnMount: false,
  });
  const xapiQuery = useQuery({
    queryKey: queryKeys.xapiStatus,
    queryFn: fetchXApiStatus,
    staleTime: 15_000,
  });
  const [showAllTools] = useShowAllTools();
  const stageTier = resolveStageTier(profileQuery.data);
  return {
    snapshot,
    nowMs,
    stageTier,
    showIdleAudition: showAllTools || STAGE_VISIBILITY_MAP[stageTier].showIdleAuditionPill,
    xApiEnabled:
      toggle.optimisticXApi ??
      xapiQuery.data?.xApiEnabled ??
      snapshot?.xApiEnabled ??
      profileQuery.data?.profile.xApiEnabled ??
      false,
    totalCallsToday: xapiQuery.data?.usageToday.totalCalls ?? 0,
    togglePending: toggle.togglePending,
    toggleError: toggle.toggleError,
    onToggleXApi: toggle.onToggleXApi,
  };
}

function ToggleErrorPill({ message }: { readonly message: string | null }) {
  if (message === null) {
    return null;
  }
  return (
    <output
      className="inline-flex items-center gap-1.5 rounded-full border border-[#e21d2d] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#fcc2c7]"
      data-testid="xapi-toggle-error"
      role="alert"
    >
      {message}
    </output>
  );
}

function AskAgentTriggerButton({
  open,
  onToggle,
}: {
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <Button
      aria-expanded={open}
      aria-label="Ask Agent (Cmd+J)"
      className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#1e5bff] bg-[#1e5bff] px-2.5 text-[12px] font-bold text-white transition-colors duration-150 hover:bg-[#1548cc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
      data-testid="ask-agent-trigger"
      onClick={onToggle}
    >
      <SparkleAgentIcon className="h-3.5 w-3.5" />
      <span>Ask Agent</span>
      <kbd className="tnum hidden rounded-[3px] border border-white/30 bg-[#103194] px-1 py-0.5 text-[10px] font-semibold text-white sm:inline">
        ⌘J
      </kbd>
    </Button>
  );
}

function BreakoutPill({ count }: { readonly count: number }) {
  if (count === 0) return null;
  return (
    <Link
      className="tnum inline-flex items-center gap-1.5 rounded-full border border-[#ffc20e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#fde07a] transition-colors duration-150 hover:bg-[#1d2b57]"
      to="/studio"
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#ffc20e]" />
      V2 Breakout ({String(count)})
    </Link>
  );
}

export function TopStatusStrip({ onOpenMobileMenu }: { readonly onOpenMobileMenu: () => void }) {
  const d = useTopStripData();
  const { open: agentOpen, toggleDrawer } = useAskAgent();
  const breakoutCount = d.snapshot?.breakoutAlerts.length ?? 0;

  return (
    <header className="flex min-h-[54px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#24345e] bg-[#080e24] px-3 py-2 lg:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#f8fafc] transition-colors duration-150 hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] lg:hidden"
          onClick={onOpenMobileMenu}
        >
          <MenuIcon className="h-4 w-4" />
        </Button>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#f8fafc]"
          data-testid="stage-badge"
        >
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#1e5bff]" />
          {formatStageTierBadge(d.stageTier)}
        </span>
        <XApiMasterPill
          isPending={d.togglePending}
          onToggle={d.onToggleXApi}
          totalCallsToday={d.totalCallsToday}
          xApiEnabled={d.xApiEnabled}
        />
        <ToggleErrorPill message={d.toggleError} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <BreakoutPill count={breakoutCount} />
        {d.showIdleAudition || d.snapshot?.activeAuditions[0] !== undefined ? (
          <AuditionPill activeAudition={d.snapshot?.activeAuditions[0]} nowMs={d.nowMs} />
        ) : null}
        <ReplyCapPill
          capStatus={d.snapshot?.dailyReplyCap.capStatus ?? "ok"}
          count={d.snapshot?.dailyReplyCap.count ?? 0}
        />
        <AskAgentTriggerButton onToggle={toggleDrawer} open={agentOpen} />
        <CommandPalette xApiEnabled={d.xApiEnabled} />
      </div>
    </header>
  );
}
