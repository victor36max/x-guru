import { Button } from "@ui-sdk/react/button";
import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import {
  type GrowthHorizonPhase,
  MONTH_2_MIN_SERIES_FOCUS_RATIO,
  MONTH_3_MIN_WINNER_FOCUS_RATIO,
  type MonthFocusGuardResult,
  evaluateMonthFocusGuard,
} from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, PORCELAIN_CARD, SKELETON_PORCELAIN } from "../../components/ui";
import type { TodayMonthFocusDto } from "../../lib";

type HorizonMode = "live" | "month_2" | "month_3";

const HORIZON_OPTIONS: readonly { readonly value: HorizonMode; readonly label: string }[] = [
  { value: "live", label: "Current Horizon" },
  { value: "month_2", label: "Month 2 (70% Series)" },
  { value: "month_3", label: "Month 3 (80% Winner)" },
];

const SEGMENT_ITEM_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-2.5 py-1 text-[12px] font-semibold text-[#334155] transition-colors duration-150 hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] data-checked:border-[#1e5bff] data-checked:bg-[#1e5bff] data-checked:text-white";

const PHASE_TITLES: Readonly<Record<GrowthHorizonPhase, string>> = {
  month_1_quest: "Month 1 · Execute Day 1–30 Quest",
  month_2_series_building: "Month 2 · Series Building (>=70% focus)",
  month_3_scale_winner: "Month 3 · Scale What Won (>=80% focus)",
  post_90_day_compound: "Day 90+ · Compound Core Shape (>=70% focus)",
};

function horizonAgeDays(mode: HorizonMode, actualAgeDays: number): number {
  if (mode === "month_2") {
    return 45;
  }
  if (mode === "month_3") {
    return 75;
  }
  return actualAgeDays;
}

function FocusGuardFooter({
  monthFocus,
  sideProjects,
  onIncrement,
  onReset,
}: {
  readonly monthFocus: TodayMonthFocusDto;
  readonly sideProjects: number;
  readonly onIncrement: () => void;
  readonly onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px]">
      <div className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 text-[#334155]">
        <span>Day {String(monthFocus.accountAgeDays)}</span>
        <span>30d posts: {String(monthFocus.totalPostsInWindow)}</span>
        <span>Series: {String(monthFocus.seriesPostsInWindow)}</span>
        <span>
          Top shape: {monthFocus.topShape ?? "undiscovered"} (
          {String(monthFocus.winningShapePostsInWindow)})
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="tnum font-semibold text-[#0f172a]">
          Side distractions: {String(sideProjects)}
        </span>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onIncrement}>
          Log Side Project
        </Button>
        {sideProjects > 0 ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={onReset}>
            Reset
          </Button>
        ) : null}
      </div>
    </div>
  );
}

interface FocusGuardBodyProps {
  readonly monthFocus: TodayMonthFocusDto;
  readonly evaluation: MonthFocusGuardResult;
  readonly sideProjects: number;
  readonly onIncrement: () => void;
  readonly onReset: () => void;
}

function FocusGuardBody(p: FocusGuardBodyProps) {
  const percent = Math.round(p.evaluation.focusRatio * 100);
  const targetPct = Math.round(p.evaluation.targetFocusRatio * 100);
  const alert = p.evaluation.distractionAlert;
  const indicatorClass = alert
    ? "h-full rounded-full bg-[#e21d2d] transition-[width] duration-200"
    : "h-full rounded-full bg-[#22b14c] transition-[width] duration-200";
  const badgeClass = alert
    ? "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]"
    : "rounded-full border border-[#22b14c] bg-[#f0fdf4] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]";
  const guidanceClass = alert
    ? "rounded-[6px] border border-[#e21d2d]/40 bg-[#fef2f2] px-3.5 py-2.5 text-[13px] font-medium text-[#b31623]"
    : "rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[13px] text-[#334155]";

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-bold text-[#0f172a]">
          {PHASE_TITLES[p.evaluation.phase]}
        </span>
        <span className={badgeClass}>{alert ? "Distraction Alert" : "Focus Locked In"}</span>
      </div>
      <Meter className="space-y-1.5" max={100} min={0} value={percent}>
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <MeterLabel className="font-semibold text-[#0f172a]">Focus Ratio (30d Window)</MeterLabel>
          <MeterValue className="tnum font-bold text-[#0f172a]">
            {String(percent)}%{" "}
            {targetPct > 0 ? `(target >=${String(targetPct)}%)` : "(Month 1 quest)"}
          </MeterValue>
        </div>
        <MeterTrack className="h-2.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
          <MeterIndicator className={indicatorClass} />
        </MeterTrack>
      </Meter>
      <p className={guidanceClass}>{p.evaluation.guidance}</p>
      <FocusGuardFooter
        monthFocus={p.monthFocus}
        onIncrement={p.onIncrement}
        onReset={p.onReset}
        sideProjects={p.sideProjects}
      />
    </div>
  );
}

function FocusGuardHeader({
  horizonMode,
  onHorizonChange,
}: {
  readonly horizonMode: HorizonMode;
  readonly onHorizonChange: (next: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-3.5">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Month 2–3 &ldquo;Don&apos;t Start a Podcast&rdquo; Guard
        </h2>
        <p className="text-[12px] text-[#475569]">
          Month 2: build a series ({String(Math.round(MONTH_2_MIN_SERIES_FOCUS_RATIO * 100))}%+).
          Month 3: scale what won ({String(Math.round(MONTH_3_MIN_WINNER_FOCUS_RATIO * 100))}%+).
          Nothing else.
        </p>
      </div>
      <SegmentedControl
        aria-label="Focus guard horizon"
        className="inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-1"
        onValueChange={onHorizonChange}
        value={horizonMode}
      >
        {HORIZON_OPTIONS.map((opt) => (
          <SegmentedControlItem key={opt.value} className={SEGMENT_ITEM_CLASS} value={opt.value}>
            {opt.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

export interface MonthFocusGuardCardProps {
  readonly monthFocus: TodayMonthFocusDto | undefined;
  readonly isLoading: boolean;
}

export function MonthFocusGuardCard({ monthFocus, isLoading }: MonthFocusGuardCardProps) {
  const [horizonMode, setHorizonMode] = useState<HorizonMode>("live");
  const [sideProjects, setSideProjects] = useState(0);
  const onHorizonChange = useCallback((next: string | null) => {
    if (next === "live" || next === "month_2" || next === "month_3") {
      setHorizonMode(next);
    }
  }, []);
  const onIncrement = useCallback(() => {
    setSideProjects((prev) => prev + 1);
  }, []);
  const onReset = useCallback(() => {
    setSideProjects(0);
  }, []);
  const evaluation = useMemo(() => {
    if (monthFocus === undefined) {
      return null;
    }
    return evaluateMonthFocusGuard({
      accountAgeDays: horizonAgeDays(horizonMode, monthFocus.accountAgeDays),
      totalPostsInWindow: monthFocus.totalPostsInWindow,
      seriesPostsInWindow: monthFocus.seriesPostsInWindow,
      winningShapePostsInWindow: monthFocus.winningShapePostsInWindow,
      offFormatSideProjectsStarted: sideProjects,
    });
  }, [horizonMode, monthFocus, sideProjects]);

  return (
    <section
      aria-label="Month 2–3 Don't Start a Podcast Focus Guard"
      className={PORCELAIN_CARD}
      data-testid="month-focus-guard"
    >
      <FocusGuardHeader horizonMode={horizonMode} onHorizonChange={onHorizonChange} />
      {isLoading || evaluation === null || monthFocus === undefined ? (
        <div className="space-y-3 p-5">
          <div className={`h-14 w-full ${SKELETON_PORCELAIN}`} />
        </div>
      ) : (
        <FocusGuardBody
          evaluation={evaluation}
          monthFocus={monthFocus}
          onIncrement={onIncrement}
          onReset={onReset}
          sideProjects={sideProjects}
        />
      )}
    </section>
  );
}
