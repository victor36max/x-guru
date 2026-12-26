import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { type SyntheticEvent, useCallback, useState } from "react";
import { TransitStationTrack } from "../components/transit-station-track";
import { ArrowRightIcon, BTN_PRIMARY, BTN_SECONDARY } from "../components/ui";
import {
  addTomorrowLine,
  fetchProfile,
  fetchToday,
  formatHandle,
  formatStageLabel,
  patchTodaySprint,
  queryKeys,
  useLiveEvents,
} from "../lib";
import { TodaySprintCard } from "./today/today-sprint-card";
import {
  OfflineAnchorCard,
  TodayGuardrailsCard,
  TomorrowLinesCard,
} from "./today/today-telemetry-cards";

const EMPTY_LINES: readonly string[] = [];

function CalibrationCallout() {
  return (
    <section
      aria-label="Day-Zero Calibration prompt"
      className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#1e5bff] bg-[#111b3e] px-5 py-4"
    >
      <div className="max-w-[68ch] space-y-1">
        <h2 className="text-[15px] font-bold text-white">
          Run your 3-minute Day-Zero Calibration first
        </h2>
        <p className="text-[14px] leading-[1.55] text-[#dbe4f5]">
          Audit your last 10 posts for Stranger vs. Friend legibility, scan your 2-second profile
          match, check Premium readiness, and set your starting stage—100% offline or via 2
          previewed X API calls.
        </p>
      </div>
      <Link className={BTN_PRIMARY} to="/calibration">
        <span>Launch Day-Zero Calibration</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

function useSprintMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: patchTodaySprint,
    onMutate: (patch) => {
      const previous = queryClient.getQueryData<Awaited<ReturnType<typeof fetchToday>>>(
        queryKeys.today,
      );
      if (previous !== undefined) {
        queryClient.setQueryData(queryKeys.today, {
          ...previous,
          sprint: { ...previous.sprint, ...patch },
        });
      }
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.today, ctx.previous);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
  });
}

function useTodaySprintHandlers() {
  const sprintMutation = useSprintMutation();
  const onToggleBlock1 = useCallback(
    (c: CheckedState) => {
      sprintMutation.mutate({ block1Completed: c === true });
    },
    [sprintMutation],
  );
  const onToggleBlock2 = useCallback(
    (c: CheckedState) => {
      sprintMutation.mutate({ block2Completed: c === true });
    },
    [sprintMutation],
  );
  const onToggleBlock3 = useCallback(
    (c: CheckedState) => {
      sprintMutation.mutate({ block3Completed: c === true });
    },
    [sprintMutation],
  );
  const onToggleAnchor = useCallback(
    (c: CheckedState) => {
      sprintMutation.mutate({ offlineAnchorCompleted: c === true });
    },
    [sprintMutation],
  );
  return {
    sprintPending: sprintMutation.isPending,
    onToggleBlock1,
    onToggleBlock2,
    onToggleBlock3,
    onToggleAnchor,
  };
}

function useTomorrowLineForm() {
  const queryClient = useQueryClient();
  const [lineDraft, setLineDraft] = useState("");
  const [lineError, setLineError] = useState<string | null>(null);
  const lineMutation = useMutation({
    mutationFn: addTomorrowLine,
    onSuccess: () => {
      setLineDraft("");
      setLineError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setLineError(err instanceof Error ? err.message : "Could not save line.");
    },
  });
  const onSubmitLine = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = lineDraft.trim();
      if (trimmed.length === 0) {
        setLineError("Write one concrete line before saving.");
        return;
      }
      setLineError(null);
      lineMutation.mutate(trimmed);
    },
    [lineDraft, lineMutation],
  );
  return { lineDraft, setLineDraft, lineError, linePending: lineMutation.isPending, onSubmitLine };
}

function TodayHeader({
  subtitle,
  isUncalibrated,
}: {
  readonly subtitle: string;
  readonly isUncalibrated: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Today
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link className={BTN_SECONDARY} to="/calibration">
          {isUncalibrated ? "Start Day-Zero Calibration" : "Re-run Calibration"}
        </Link>
        <Link className={BTN_PRIMARY} to="/studio">
          <span>Open Studio</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

interface TodayGridProps {
  readonly todayData: Awaited<ReturnType<typeof fetchToday>> | undefined;
  readonly isLoading: boolean;
  readonly profile: Awaited<ReturnType<typeof fetchProfile>>["profile"] | undefined;
  readonly live: ReturnType<typeof useLiveEvents>["snapshot"];
  readonly nowMs: number;
  readonly sprint: ReturnType<typeof useTodaySprintHandlers>;
  readonly lineForm: ReturnType<typeof useTomorrowLineForm>;
}

function TodayGrid(p: TodayGridProps) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <TodaySprintCard
        isLoading={p.isLoading}
        isPending={p.sprint.sprintPending}
        onToggleBlock1={p.sprint.onToggleBlock1}
        onToggleBlock2={p.sprint.onToggleBlock2}
        onToggleBlock3={p.sprint.onToggleBlock3}
        questSummary={p.todayData?.questSummary}
        sprint={p.todayData?.sprint}
      />
      <div className="space-y-5">
        <TodayGuardrailsCard
          expiredScratchCount={p.todayData?.expiredScratch.length ?? 0}
          isLoading={p.isLoading}
          live={p.live ?? p.todayData?.live}
          nowMs={p.nowMs}
          selfQuoteDueCount={p.todayData?.selfQuoteDue.length ?? 0}
        />
        <TomorrowLinesCard
          isPending={p.lineForm.linePending}
          lineDraft={p.lineForm.lineDraft}
          lineError={p.lineForm.lineError}
          lines={p.todayData?.sprint.tomorrowThreeLinesJson ?? EMPTY_LINES}
          onDraftChange={p.lineForm.setLineDraft}
          onSubmit={p.lineForm.onSubmitLine}
        />
        <OfflineAnchorCard
          isPending={p.sprint.sprintPending}
          onToggleAnchor={p.sprint.onToggleAnchor}
          profile={p.profile}
          sprint={p.todayData?.sprint}
        />
      </div>
    </div>
  );
}

function TodayErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Today cockpit data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function TodayWorkspace() {
  const { snapshot, nowMs } = useLiveEvents();
  const todayQuery = useQuery({
    queryKey: queryKeys.today,
    queryFn: fetchToday,
    staleTime: 15_000,
  });
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
  });
  const sprint = useTodaySprintHandlers();
  const lineForm = useTomorrowLineForm();
  const onRetry = useCallback(() => {
    void todayQuery.refetch();
    void profileQuery.refetch();
  }, [profileQuery, todayQuery]);

  const profile = profileQuery.data?.profile;
  const isUncalibrated = profile !== undefined && profile.handle.trim().length === 0;
  const subtitle =
    profile === undefined
      ? "Loading your 60-minute daily loop…"
      : `${formatHandle(profile.handle)} · ${formatStageLabel(profile.currentStage)} · 60-minute daily operating loop`;

  return (
    <div className="space-y-5">
      <TodayHeader isUncalibrated={isUncalibrated} subtitle={subtitle} />
      {todayQuery.isError ? <TodayErrorBanner onRetry={onRetry} /> : null}
      {isUncalibrated ? <CalibrationCallout /> : null}
      <TransitStationTrack
        isLoading={todayQuery.isLoading}
        questSummary={todayQuery.data?.questSummary}
      />
      <TodayGrid
        isLoading={todayQuery.isLoading}
        lineForm={lineForm}
        live={snapshot}
        nowMs={nowMs}
        profile={profile}
        sprint={sprint}
        todayData={todayQuery.data}
      />
    </div>
  );
}
