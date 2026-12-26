import type { CheckedState } from "@ui-sdk/react/checkbox";
import {
  type DailyScheduleSlot,
  type DailySlotId,
  type DailySprintSlots,
  SIXTY_MINUTE_SCHEDULE,
  TWENTY_TWENTY_TWENTY_BLOCKS,
  type TwentyMinuteBlock,
} from "@x-guru/core";
import { useCallback } from "react";
import { CheckboxField } from "../../components/ui";
import type { SlotFieldKey } from "./today-hooks";

export const SLOT_ID_TO_KEY: Readonly<Record<DailySlotId, SlotFieldKey>> = {
  read_topics: "readAndSaveDone",
  write_posts: "writeTwoPostsDone",
  quote_train: "quoteClimbingDone",
  replies_and_names: "answerAndFiveRepliesDone",
  daily_log: "dailyLogDone",
  collect_tomorrow: "tomorrowThreeLinesDone",
};

const BLOCK_TITLES: Readonly<Record<TwentyMinuteBlock["block"], string>> = {
  morning: "Block 1 · Morning (20m)",
  lunch: "Block 2 · Lunch (20m)",
  evening: "Block 3 · Evening (20m)",
};

const BLOCK_SHORT_NAMES: Readonly<Record<TwentyMinuteBlock["block"], string>> = {
  morning: "Morning",
  lunch: "Lunch",
  evening: "Evening",
};

function formatSlotBlockSplit(slotId: DailySlotId): string {
  const parts: string[] = [];
  for (const block of TWENTY_TWENTY_TWENTY_BLOCKS) {
    for (const entry of block.slotBreakdown) {
      if (entry.slotId === slotId) {
        parts.push(`${BLOCK_SHORT_NAMES[block.block]} ${String(entry.minutes)}m`);
      }
    }
  }
  return parts.join(" + ");
}

export function countCompletedSlots(slots: DailySprintSlots): {
  readonly count: number;
  readonly minutes: number;
} {
  let count = 0;
  let minutes = 0;
  for (const slot of SIXTY_MINUTE_SCHEDULE) {
    if (slots[SLOT_ID_TO_KEY[slot.id]]) {
      count += 1;
      minutes += slot.minutes;
    }
  }
  return { count, minutes };
}

function SprintSlotItem({
  slot,
  checked,
  isPending,
  onToggleSlot,
}: {
  readonly slot: DailyScheduleSlot;
  readonly checked: boolean;
  readonly isPending: boolean;
  readonly onToggleSlot: (slotKey: SlotFieldKey, checked: boolean) => void;
}) {
  const slotKey = SLOT_ID_TO_KEY[slot.id];
  const handleChange = useCallback(
    (next: CheckedState) => {
      onToggleSlot(slotKey, next === true);
    },
    [onToggleSlot, slotKey],
  );
  const splitLabel = formatSlotBlockSplit(slot.id);

  return (
    <div
      className={
        checked
          ? "flex items-start justify-between gap-3 rounded-[6px] border border-[#22b14c]/40 bg-[#f0fdf4] px-3 py-2.5"
          : "flex items-start justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2.5"
      }
    >
      <CheckboxField
        checked={checked}
        className="flex min-w-0 flex-1 items-start gap-2.5"
        description={slot.why}
        disabled={isPending}
        label={`${String(slot.minutes)}m — ${slot.action}`}
        onCheckedChange={handleChange}
      />
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-bold text-[#0f172a]">
          {String(slot.minutes)}m
        </span>
        <span className="tnum text-[11px] font-medium text-[#475569]">{splitLabel}</span>
      </div>
    </div>
  );
}

export interface BlockSectionProps {
  readonly block: TwentyMinuteBlock;
  readonly checked: boolean;
  readonly isPending: boolean;
  readonly onToggleBlock: (checked: CheckedState) => void;
}

export function BlockSection(p: BlockSectionProps) {
  const rowClass = p.checked
    ? "space-y-2.5 bg-[#f0fdf4]/50 px-5 py-3.5 transition-colors duration-150"
    : "space-y-2.5 px-5 py-3.5 transition-colors duration-150 hover:bg-[#eff4ff]/45";
  const breakdownSummary = p.block.slotBreakdown
    .map((entry) => `${String(entry.minutes)}m`)
    .join(" + ");

  return (
    <div className={rowClass} data-testid={`sprint-block-${p.block.block}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <CheckboxField
          checked={p.checked}
          className="flex min-w-0 flex-1 items-start gap-3"
          description={`${breakdownSummary} = ${String(p.block.minutes)}m focused block`}
          disabled={p.isPending}
          label={BLOCK_TITLES[p.block.block]}
          onCheckedChange={p.onToggleBlock}
        />
        <span
          className={
            p.block.opensTwoHourAuditionWindow
              ? "shrink-0 rounded-full border border-[#1e5bff]/40 bg-[#eff4ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1548cc]"
              : "shrink-0 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
          }
        >
          {p.block.opensTwoHourAuditionWindow ? "Opens 2h Audition" : "Wrap & Log"}
        </span>
      </div>
      <ul className="space-y-1.5 pl-7">
        {p.block.slotBreakdown.map((entry) => (
          <li
            key={`${p.block.block}-${entry.slotId}-${String(entry.minutes)}`}
            className="flex items-baseline justify-between gap-3 rounded-[4px] border border-[#cbd5e1]/80 bg-white px-2.5 py-1.5 text-[12px]"
          >
            <span className="text-[#0f172a]">{entry.focus}</span>
            <span className="tnum shrink-0 font-bold text-[#1548cc]">{String(entry.minutes)}m</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TwentyMinuteBlocksSection({
  block1Completed,
  block2Completed,
  block3Completed,
  isPending,
  onToggleBlock1,
  onToggleBlock2,
  onToggleBlock3,
}: {
  readonly block1Completed: boolean;
  readonly block2Completed: boolean;
  readonly block3Completed: boolean;
  readonly isPending: boolean;
  readonly onToggleBlock1: (checked: CheckedState) => void;
  readonly onToggleBlock2: (checked: CheckedState) => void;
  readonly onToggleBlock3: (checked: CheckedState) => void;
}) {
  const blockHandlers = {
    morning: { checked: block1Completed, onChange: onToggleBlock1 },
    lunch: { checked: block2Completed, onChange: onToggleBlock2 },
    evening: { checked: block3Completed, onChange: onToggleBlock3 },
  };
  return (
    <div className="divide-y divide-[#cbd5e1]">
      {TWENTY_TWENTY_TWENTY_BLOCKS.map((block) => (
        <BlockSection
          key={block.block}
          block={block}
          checked={blockHandlers[block.block].checked}
          isPending={isPending}
          onToggleBlock={blockHandlers[block.block].onChange}
        />
      ))}
    </div>
  );
}

export function SixSlotScheduleSection({
  slots,
  isPending,
  onToggleSlot,
}: {
  readonly slots: DailySprintSlots;
  readonly isPending: boolean;
  readonly onToggleSlot: (slotKey: SlotFieldKey, checked: boolean) => void;
}) {
  return (
    <div className="space-y-2.5 border-t border-[#cbd5e1] bg-[#f8fafc] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">6-Slot Timed Checklist</h3>
        <span className="tnum text-[12px] font-semibold text-[#475569]">
          10 + 15 + 5 + 20 + 5 + 5 = 60m
        </span>
      </div>
      <div className="space-y-2">
        {SIXTY_MINUTE_SCHEDULE.map((slot) => (
          <SprintSlotItem
            key={slot.id}
            checked={slots[SLOT_ID_TO_KEY[slot.id]]}
            isPending={isPending}
            onToggleSlot={onToggleSlot}
            slot={slot}
          />
        ))}
      </div>
    </div>
  );
}
