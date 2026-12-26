import type { QuestProgressSummary } from "@x-guru/core";

interface StationNode {
  readonly day: number;
  readonly label: string;
}

const MILESTONE_STATIONS: readonly StationNode[] = [
  { day: 1, label: "D1 4-Lines" },
  { day: 5, label: "D5 Connect" },
  { day: 14, label: "D14 Batch" },
  { day: 21, label: "D21 Shape" },
  { day: 30, label: "D30 Numbers" },
];

interface StationItemProps {
  readonly station: StationNode;
  readonly index: number;
  readonly completedCount: number;
  readonly currentDay: number;
}

function StationItem({ station, index, completedCount, currentDay }: StationItemProps) {
  const isLast = index === MILESTONE_STATIONS.length - 1;
  const isCompleted = completedCount >= station.day;
  const prevDay = MILESTONE_STATIONS[index - 1]?.day ?? 0;
  const isCurrent =
    !isCompleted && currentDay <= station.day && (index === 0 || currentDay > prevDay);
  const nextDay = MILESTONE_STATIONS[index + 1]?.day ?? 30;
  const lineCompleted = !isLast && completedCount >= nextDay;
  const lineActive = !isLast && !lineCompleted && currentDay >= station.day;

  const dotClass = isCompleted
    ? "block h-3.5 w-3.5 rounded-full border-[3px] border-[#22b14c] bg-[#22b14c]"
    : isCurrent
      ? "block h-[18px] w-[18px] -translate-y-[2px] rounded-full border-[4px] border-[#1e5bff] bg-white"
      : "block h-3.5 w-3.5 rounded-full border-[3px] border-[#36497a] bg-[#0b1230]";
  const labelClass = isCurrent
    ? "tnum mt-2 text-center text-[11px] font-bold text-[#f8fafc]"
    : isCompleted
      ? "tnum mt-2 text-center text-[11px] font-semibold text-[#7ede99]"
      : "tnum mt-2 text-center text-[11px] font-medium text-[#94a3b8]";
  const lineClass = lineCompleted
    ? "mx-1 mt-[5px] h-1 min-w-[10px] flex-1 rounded-full bg-[#22b14c] sm:mx-1.5"
    : lineActive
      ? "mx-1 mt-[5px] h-1 min-w-[10px] flex-1 rounded-full bg-[#1e5bff] sm:mx-1.5"
      : "mx-1 mt-[5px] h-1 min-w-[10px] flex-1 rounded-full bg-[#24345e] sm:mx-1.5";

  return (
    <li className={isLast ? "flex items-start" : "flex flex-1 items-start"}>
      <div className="flex flex-col items-center">
        <span aria-current={isCurrent ? "step" : undefined} className={dotClass} />
        <span className={labelClass}>{station.label}</span>
      </div>
      {isLast ? null : <div aria-hidden="true" className={lineClass} />}
    </li>
  );
}

export interface TransitStationTrackProps {
  readonly questSummary: QuestProgressSummary | undefined;
  readonly isLoading?: boolean;
}

function TrackLoadingSkeleton() {
  return (
    <section
      aria-label="30-Day Transit Station Track"
      className="rounded-[8px] border border-[#24345e] bg-[#111b3e] px-5 py-4"
    >
      <div className="h-4 w-56 animate-pulse rounded-[4px] bg-[#1d2b57]" />
      <div className="mt-4 h-5 w-full animate-pulse rounded-[4px] bg-[#1d2b57]" />
    </section>
  );
}

export function TransitStationTrack({ questSummary, isLoading = false }: TransitStationTrackProps) {
  if (isLoading || questSummary === undefined) {
    return <TrackLoadingSkeleton />;
  }

  const currentDay = questSummary.nextDay?.day ?? 30;
  const nextLabel =
    questSummary.nextDay === null || questSummary.nextDay === undefined
      ? "All 30 stations completed"
      : `Next: Day ${String(questSummary.nextDay.day)} — ${questSummary.nextDay.task}`;

  return (
    <section
      aria-label="30-Day Transit Station Track"
      className="rounded-[8px] border border-[#24345e] bg-[#111b3e] px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#1e5bff]"
          />
          <h2 className="text-[13px] font-bold tracking-[0.02em] text-[#f8fafc]">
            30-Day Zero-to-Traction Line
          </h2>
          <span className="text-[12px] text-[#94a3b8]">{nextLabel}</span>
        </div>
        <span className="tnum shrink-0 whitespace-nowrap rounded-full border border-[#24345e] bg-[#080e24] px-2.5 py-0.5 text-[12px] font-semibold text-[#dbe4f5]">
          {String(questSummary.completedCount)} / 30 days
        </span>
      </div>
      <ol className="mt-4 flex items-start justify-between gap-0">
        {MILESTONE_STATIONS.map((station, index) => (
          <StationItem
            key={station.day}
            completedCount={questSummary.completedCount}
            currentDay={currentDay}
            index={index}
            station={station}
          />
        ))}
      </ol>
    </section>
  );
}
