import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import {
  type QuestDayDefinition,
  type QuestDayStatus,
  type QuestPhaseId,
  type QuestProgressSummary,
  THIRTY_DAY_QUESTS,
} from "@x-guru/core";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  PORCELAIN_CARD,
  PORCELAIN_TAB_CLASS,
  SKELETON_PORCELAIN,
} from "../../components/ui";
import {
  type QuestDayRecordDto,
  type QuestListResponseDto,
  pollForDomElementAndBeacon,
  useAgentQuestDay,
} from "../../lib";
import { ActiveMissionSpotlight, MissionToolLink } from "./today-quest-spotlight";

const PHASE_TABS: readonly {
  readonly id: QuestPhaseId;
  readonly shortLabel: string;
}[] = [
  { id: "get_a_face", shortLabel: "D1–7 · Face" },
  { id: "make_noise", shortLabel: "D8–14 · Noise" },
  { id: "find_the_shape", shortLabel: "D15–21 · Shape" },
  { id: "ride_it", shortLabel: "D22–30 · Ride" },
];

const STATUS_PILL_CLASSES: Readonly<Record<QuestDayStatus, string>> = {
  completed:
    "rounded-full border border-[#22b14c]/40 bg-[#f0fdf4] px-2 py-0.5 text-[11px] font-bold text-[#125c28]",
  in_progress:
    "rounded-full border border-[#1e5bff]/40 bg-[#eff4ff] px-2 py-0.5 text-[11px] font-bold text-[#1548cc]",
  skipped:
    "rounded-full border border-[#b45309]/40 bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold text-[#b45309]",
  pending:
    "rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#475569]",
};

const STATUS_LABELS: Readonly<Record<QuestDayStatus, string>> = {
  completed: "Done",
  in_progress: "Active",
  skipped: "Skipped",
  pending: "Pending",
};

interface QuestDayRowProps {
  readonly def: QuestDayDefinition;
  readonly record: QuestDayRecordDto | undefined;
  readonly isPending: boolean;
  readonly onUpdateDay: (dayNumber: number, status: QuestDayStatus, notes?: string | null) => void;
}

function QuestDayActions({
  def,
  isDone,
  status,
  isPending,
  onToggleComplete,
  onSkip,
}: {
  readonly def: QuestDayDefinition;
  readonly isDone: boolean;
  readonly status: QuestDayStatus;
  readonly isPending: boolean;
  readonly onToggleComplete: () => void;
  readonly onSkip: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <MissionToolLink def={def} />
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={isPending}
        focusableWhenDisabled
        onClick={onToggleComplete}
      >
        {isDone ? "Reopen" : "Complete"}
      </Button>
      {isDone ? null : (
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={isPending}
          focusableWhenDisabled
          onClick={onSkip}
        >
          {status === "skipped" ? "Unskip" : "Skip"}
        </Button>
      )}
    </div>
  );
}

function QuestDayRow(p: QuestDayRowProps) {
  const status: QuestDayStatus = p.record?.status ?? "pending";
  const isDone = status === "completed";
  const onToggleComplete = useCallback(() => {
    p.onUpdateDay(p.def.day, isDone ? "pending" : "completed", p.record?.notes ?? null);
  }, [isDone, p]);
  const onSkip = useCallback(() => {
    p.onUpdateDay(p.def.day, status === "skipped" ? "pending" : "skipped", p.record?.notes ?? null);
  }, [p, status]);
  const rowClass = isDone
    ? "space-y-2.5 bg-[#f0fdf4]/40 px-5 py-3.5"
    : "space-y-2.5 px-5 py-3.5 transition-colors duration-150 hover:bg-[#eff4ff]/40";
  const notes = p.record?.notes;

  return (
    <li className={rowClass} data-testid={`quest-day-row-${String(p.def.day)}`}>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tnum text-[12px] font-bold text-[#0f172a]">Day {String(p.def.day)}</span>
          <span className={STATUS_PILL_CLASSES[status]}>{STATUS_LABELS[status]}</span>
          <span className="text-[12px] font-medium text-[#475569]">{p.def.toolHint}</span>
        </div>
        <p className="max-w-[68ch] text-[13px] leading-[1.5] text-[#0f172a]">{p.def.task}</p>
        {notes === null || notes === undefined || notes.length === 0 ? null : (
          <p className="text-[12px] text-[#475569]">Note: {notes}</p>
        )}
      </div>
      <QuestDayActions
        def={p.def}
        isDone={isDone}
        isPending={p.isPending}
        onSkip={onSkip}
        onToggleComplete={onToggleComplete}
        status={status}
      />
    </li>
  );
}

function QuestPhaseBrowser({
  activePhase,
  onPhaseChange,
  recordByDay,
  isPending,
  onUpdateDay,
}: {
  readonly activePhase: string;
  readonly onPhaseChange: (next: string | null) => void;
  readonly recordByDay: ReadonlyMap<number, QuestDayRecordDto>;
  readonly isPending: boolean;
  readonly onUpdateDay: (dayNumber: number, status: QuestDayStatus, notes?: string | null) => void;
}) {
  return (
    <Tabs onValueChange={onPhaseChange} value={activePhase}>
      <div className="border-b border-[#cbd5e1] bg-[#f1f5f9] px-5 py-2.5">
        <TabsList aria-label="30-day quest phases" className="flex flex-wrap items-center gap-1">
          {PHASE_TABS.map((phase) => (
            <TabsTab key={phase.id} className={PORCELAIN_TAB_CLASS} value={phase.id}>
              {phase.shortLabel}
            </TabsTab>
          ))}
        </TabsList>
      </div>
      {PHASE_TABS.map((phase) => (
        <TabsPanel key={phase.id} value={phase.id}>
          <ul className="divide-y divide-[#cbd5e1]">
            {THIRTY_DAY_QUESTS.filter((item) => item.phase === phase.id).map((def) => (
              <QuestDayRow
                key={def.day}
                def={def}
                isPending={isPending}
                onUpdateDay={onUpdateDay}
                record={recordByDay.get(def.day)}
              />
            ))}
          </ul>
        </TabsPanel>
      ))}
    </Tabs>
  );
}

export interface TodayQuestCardProps {
  readonly questSummary: QuestProgressSummary | undefined;
  readonly questData: QuestListResponseDto | undefined;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onUpdateDay: (dayNumber: number, status: QuestDayStatus, notes?: string | null) => void;
}

function QuestCardHeader({ completedCount }: { readonly completedCount: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-3.5">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">Day 1–30 Mission Engine</h2>
        <p className="text-[12px] text-[#475569]">
          One main mission per day on top of your 60-minute sprint — wired directly to its tool.
        </p>
      </div>
      <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#0f172a]">
        {String(completedCount)} / 30 completed
      </span>
    </div>
  );
}

function phaseForQuestDay(day: number): QuestPhaseId {
  if (day <= 7) {
    return "get_a_face";
  }
  if (day <= 14) {
    return "make_noise";
  }
  if (day <= 21) {
    return "find_the_shape";
  }
  return "ride_it";
}

function useQuestPhaseSelection(defaultPhase: QuestPhaseId | undefined) {
  const [selectedPhase, setSelectedPhase] = useState<string | null>(null);
  const cancelPollRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cancelPollRef.current?.();
      cancelPollRef.current = null;
    },
    [],
  );
  const onPhaseChange = useCallback((next: string | null) => {
    setSelectedPhase(next);
  }, []);
  const handleAgentQuestDay = useCallback((day: number) => {
    setSelectedPhase(phaseForQuestDay(day));
    cancelPollRef.current?.();
    cancelPollRef.current = pollForDomElementAndBeacon(`quest_day:${String(day)}`, () =>
      document.querySelector(`[data-testid="quest-day-row-${String(day)}"]`),
    );
  }, []);
  useAgentQuestDay(handleAgentQuestDay);
  return { activePhase: selectedPhase ?? defaultPhase ?? "get_a_face", onPhaseChange };
}

export function TodayQuestCard(p: TodayQuestCardProps) {
  const { activePhase, onPhaseChange } = useQuestPhaseSelection(p.questSummary?.currentPhase);
  const recordByDay = new Map<number, QuestDayRecordDto>();
  for (const row of p.questData?.days ?? []) {
    recordByDay.set(row.dayNumber, row);
  }
  const nextDay = p.questSummary?.nextDay;

  return (
    <section aria-label="30-Day Zero-to-Traction Mission Engine" className={PORCELAIN_CARD}>
      <QuestCardHeader completedCount={p.questSummary?.completedCount ?? 0} />
      {p.errorMessage === null ? null : (
        <div
          className="border-b border-[#e21d2d]/30 bg-[#fef2f2] px-5 py-2.5 text-[13px] font-semibold text-[#b31623]"
          role="alert"
        >
          {p.errorMessage}
        </div>
      )}
      {p.isLoading && p.questSummary === undefined ? (
        <div className="space-y-3 p-5">
          <div className={`h-24 w-full ${SKELETON_PORCELAIN}`} />
          <div className={`h-16 w-full ${SKELETON_PORCELAIN}`} />
        </div>
      ) : (
        <>
          <ActiveMissionSpotlight
            isPending={p.isPending}
            nextDay={nextDay}
            onUpdateDay={p.onUpdateDay}
            record={nextDay === undefined ? undefined : recordByDay.get(nextDay.day)}
          />
          <QuestPhaseBrowser
            activePhase={activePhase}
            isPending={p.isPending}
            onPhaseChange={onPhaseChange}
            onUpdateDay={p.onUpdateDay}
            recordByDay={recordByDay}
          />
        </>
      )}
    </section>
  );
}
