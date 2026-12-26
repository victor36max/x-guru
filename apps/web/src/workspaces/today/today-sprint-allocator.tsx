import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import {
  SELF_COMPETITION_MULTIPLIERS,
  type VolumeScalingAllocation,
  allocateDailyVolumeSchedule,
} from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import { PORCELAIN_SEGMENT_CLASS } from "../../components/ui";

const BUDGET_PRESETS = [
  { value: "60", label: "60m (Standard)" },
  { value: "90", label: "90m" },
  { value: "120", label: "2h" },
  { value: "180", label: "3h Scale" },
] as const;

const DECAY_LADDER = SELF_COMPETITION_MULTIPLIERS.map(
  (m) => `${String(Math.round(m * 100))}%`,
).join(" → ");

function StatBox({
  label,
  value,
  hint,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <p className="text-[11px] font-semibold tracking-[0.03em] text-[#475569] uppercase">
        {label}
      </p>
      <p className="tnum mt-1 text-[20px] font-bold leading-[1.2] text-[#0f172a]">{value}</p>
      <p className="tnum mt-0.5 text-[12px] text-[#475569]">{hint}</p>
    </div>
  );
}

function AllocationStatsGrid({ allocation }: { readonly allocation: VolumeScalingAllocation }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatBox
        hint={`${String(allocation.hooksPerPost)} hooks each`}
        label="Original Posts"
        value={String(allocation.originalPostsTarget)}
      />
      <StatBox
        hint="Never longer posts"
        label="Time / Post"
        value={`${allocation.minutesPerOriginalPost.toFixed(1)}m`}
      />
      <StatBox
        hint="2h audition spacing"
        label="Spaced Windows"
        value={String(allocation.spacedAuditionWindows)}
      />
      <StatBox
        hint="Under 80/day line"
        label="External Replies"
        value={String(allocation.externalRepliesTarget)}
      />
    </div>
  );
}

function buildAllocationRows(a: VolumeScalingAllocation) {
  const quoteLabel = a.movingTrainQuotesTarget === 1 ? "post" : "posts";
  return [
    { id: "read", label: "Read 3 topics & save climbing posts", mins: a.readTopicsMinutes },
    {
      id: "write",
      label: `Write ${String(a.originalPostsTarget)} original posts (${String(a.hooksPerPost)} hooks each)`,
      mins: a.writePostsMinutes,
    },
    {
      id: "quote",
      label: `Quote ${String(a.movingTrainQuotesTarget)} climbing ${quoteLabel}`,
      mins: a.quoteTrainMinutes,
    },
    {
      id: "replies",
      label: `Answer everyone + ${String(a.externalRepliesTarget)} external replies (<=80/day cap)`,
      mins: a.repliesMinutes,
    },
    {
      id: "log",
      label: "5-minute daily log (followers, best post, 1 strange thing)",
      mins: a.dailyLogMinutes,
    },
    { id: "tomorrow", label: "Collect 3 lines for tomorrow", mins: a.collectTomorrowMinutes },
  ];
}

function AllocationSlotTable({ allocation }: { readonly allocation: VolumeScalingAllocation }) {
  const slotRows = buildAllocationRows(allocation);
  return (
    <div className="overflow-hidden rounded-[6px] border border-[#cbd5e1] bg-white">
      <div className="flex items-center justify-between border-b border-[#cbd5e1] bg-[#f1f5f9] px-3.5 py-2 text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
        <span>Scaled Slot Allocation</span>
        <span className="tnum">{String(allocation.availableMinutes)} min total</span>
      </div>
      <ul className="divide-y divide-[#cbd5e1]">
        {slotRows.map((row) => (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
          >
            <span className="text-[#0f172a]">{row.label}</span>
            <span className="tnum shrink-0 rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[12px] font-bold text-[#0f172a]">
              {String(row.mins)}m
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AllocatorHeader({
  minutesStr,
  onBudgetChange,
}: {
  readonly minutesStr: string;
  readonly onBudgetChange: (next: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-[14px] font-bold text-[#0f172a]">3-Hour Volume-Scaling Allocator</h3>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          More time adds spaced posts across 2h audition windows — never longer essays.
        </p>
      </div>
      <SegmentedControl
        aria-label="Daily time budget"
        className="inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-1"
        onValueChange={onBudgetChange}
        value={minutesStr}
      >
        {BUDGET_PRESETS.map((preset) => (
          <SegmentedControlItem
            key={preset.value}
            className={PORCELAIN_SEGMENT_CLASS}
            value={preset.value}
          >
            {preset.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

export function VolumeScalingAllocator() {
  const [minutesStr, setMinutesStr] = useState("180");
  const onBudgetChange = useCallback((next: string | null) => {
    if (next !== null) {
      setMinutesStr(next);
    }
  }, []);
  const minutes = Number(minutesStr);
  const allocation = useMemo(
    () => allocateDailyVolumeSchedule(Number.isFinite(minutes) && minutes >= 20 ? minutes : 60),
    [minutes],
  );

  return (
    <div className="space-y-4 p-5" data-testid="volume-scaling-allocator">
      <AllocatorHeader minutesStr={minutesStr} onBudgetChange={onBudgetChange} />
      <div className="space-y-1.5 rounded-[6px] border border-[#1e5bff]/30 bg-[#eff4ff] px-3.5 py-2.5 text-[13px] text-[#0f172a]">
        <p className="font-medium">{allocation.scalingPrinciple}</p>
        <p className="tnum text-[12px] text-[#334155]">
          Self-competition decay inside a 2h window:{" "}
          <span className="font-bold text-[#b45309]">{DECAY_LADDER}</span>. Space original posts by
          at least 2 hours so each clears its own audition at 100%.
        </p>
      </div>
      <AllocationStatsGrid allocation={allocation} />
      <AllocationSlotTable allocation={allocation} />
    </div>
  );
}
