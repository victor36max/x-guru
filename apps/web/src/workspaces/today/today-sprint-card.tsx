import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/react/progress";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useEffect, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, PORCELAIN_CARD, SKELETON_PORCELAIN } from "../../components/ui";
import type { DailySprintDto } from "../../lib";
import type { SlotFieldKey } from "./today-hooks";
import { VolumeScalingAllocator } from "./today-sprint-allocator";
import { BLOCK_META, BlockSection, countCompletedSlots } from "./today-sprint-blocks";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3 py-1.5 text-[12px] font-semibold text-[#475569] transition-colors duration-150 hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function useBlockTimer() {
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const id = running
      ? window.setInterval(() => {
          setSecondsLeft((prev) => {
            if (prev <= 1) {
              setRunning(false);
              return 0;
            }
            return prev - 1;
          });
        }, 1000)
      : null;
    return () => {
      if (id !== null) {
        window.clearInterval(id);
      }
    };
  }, [running]);

  const onToggleTimer = useCallback(() => {
    setRunning((prev) => !prev);
  }, []);
  const onResetTimer = useCallback(() => {
    setRunning(false);
    setSecondsLeft(20 * 60);
  }, []);

  return { secondsLeft, running, onToggleTimer, onResetTimer };
}

function SprintProgressToolbar({
  slotCount,
  slotMinutes,
}: {
  readonly slotCount: number;
  readonly slotMinutes: number;
}) {
  const timer = useBlockTimer();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3">
      <div className="min-w-[180px] flex-1">
        <Progress className="space-y-1.5" max={60} value={slotMinutes}>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <ProgressLabel className="font-semibold text-[#0f172a]">
              6-Slot Sprint Progress
            </ProgressLabel>
            <span className="tnum font-bold text-[#0f172a]">
              {String(slotCount)} / 6 slots · {String(slotMinutes)} / 60m
            </span>
          </div>
          <ProgressTrack className="h-2 w-full overflow-hidden rounded-full bg-[#cbd5e1]">
            <ProgressIndicator className="h-full rounded-full bg-[#1e5bff] transition-[width] duration-200 data-complete:bg-[#22b14c]" />
          </ProgressTrack>
        </Progress>
      </div>
      <div className="flex items-center gap-2">
        <span
          className="tnum rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-[13px] font-bold text-[#0f172a]"
          data-testid="block-timer-display"
        >
          {formatTimerClock(timer.secondsLeft)}
        </span>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={timer.onToggleTimer}>
          {timer.running ? "Pause 20m" : "Start 20m"}
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={timer.onResetTimer}>
          Reset
        </Button>
      </div>
    </div>
  );
}

export interface TodaySprintCardProps {
  readonly sprint: DailySprintDto | undefined;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly onToggleBlock1: (checked: CheckedState) => void;
  readonly onToggleBlock2: (checked: CheckedState) => void;
  readonly onToggleBlock3: (checked: CheckedState) => void;
  readonly onToggleSlot: (slotKey: SlotFieldKey, checked: boolean) => void;
}

function SprintCockpitPanel(
  p: Omit<TodaySprintCardProps, "isLoading"> & { readonly sprint: DailySprintDto },
) {
  const slotStats = countCompletedSlots(p.sprint.slotsJson);
  const blockHandlers = {
    morning: { checked: p.sprint.block1Completed, onChange: p.onToggleBlock1 },
    lunch: { checked: p.sprint.block2Completed, onChange: p.onToggleBlock2 },
    evening: { checked: p.sprint.block3Completed, onChange: p.onToggleBlock3 },
  };
  return (
    <div>
      <SprintProgressToolbar slotCount={slotStats.count} slotMinutes={slotStats.minutes} />
      <div className="divide-y divide-[#cbd5e1]">
        {BLOCK_META.map((block) => (
          <BlockSection
            key={block.key}
            block={block}
            checked={blockHandlers[block.key].checked}
            isPending={p.isPending}
            onToggleBlock={blockHandlers[block.key].onChange}
            onToggleSlot={p.onToggleSlot}
            slots={p.sprint.slotsJson}
          />
        ))}
      </div>
    </div>
  );
}

function SprintCardHeader({ completedBlocks }: { readonly completedBlocks: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbd5e1] px-5 py-3.5">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          60-Minute Daily Sprint (20 / 20 / 20)
        </h2>
        <p className="text-[12px] text-[#475569]">
          Six timed slots across morning, lunch, and evening — then step away.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#0f172a]">
          {String(completedBlocks)} / 3 blocks
        </span>
        <TabsList
          aria-label="Sprint schedule mode"
          className="inline-flex items-center gap-1 rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-1"
        >
          <TabsTab className={TAB_CLASS} value="sprint">
            60m Sprint
          </TabsTab>
          <TabsTab className={TAB_CLASS} value="allocator">
            3h Scaler
          </TabsTab>
        </TabsList>
      </div>
    </div>
  );
}

export function TodaySprintCard(props: TodaySprintCardProps) {
  const { sprint, isLoading, isPending } = props;
  const completedBlocks =
    (sprint?.block1Completed === true ? 1 : 0) +
    (sprint?.block2Completed === true ? 1 : 0) +
    (sprint?.block3Completed === true ? 1 : 0);

  return (
    <section aria-label="60-Minute Daily Sprint" className={PORCELAIN_CARD}>
      <Tabs defaultValue="sprint">
        <SprintCardHeader completedBlocks={completedBlocks} />
        <TabsPanel value="sprint">
          {isLoading || sprint === undefined ? (
            <div className="space-y-3 p-5">
              <div className={`h-16 w-full ${SKELETON_PORCELAIN}`} />
              <div className={`h-24 w-full ${SKELETON_PORCELAIN}`} />
              <div className={`h-24 w-full ${SKELETON_PORCELAIN}`} />
            </div>
          ) : (
            <SprintCockpitPanel
              isPending={isPending}
              onToggleBlock1={props.onToggleBlock1}
              onToggleBlock2={props.onToggleBlock2}
              onToggleBlock3={props.onToggleBlock3}
              onToggleSlot={props.onToggleSlot}
              sprint={sprint}
            />
          )}
        </TabsPanel>
        <TabsPanel value="allocator">
          <VolumeScalingAllocator />
        </TabsPanel>
      </Tabs>
    </section>
  );
}
