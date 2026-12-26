import type { CheckedState } from "@ui-sdk/react/checkbox";
import {
  type DailySlotId,
  type DailySprintSlots,
  SIXTY_MINUTE_SCHEDULE,
  TWENTY_TWENTY_TWENTY_BLOCKS,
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

const BLOCK_SLOTS: Readonly<Record<"morning" | "lunch" | "evening", readonly DailySlotId[]>> = {
  morning: ["read_topics", "write_posts"],
  lunch: ["quote_train", "replies_and_names"],
  evening: ["daily_log", "collect_tomorrow"],
};

export const BLOCK_META = [
  {
    key: "morning" as const,
    label: "Block 1 · Morning (20m)",
    description:
      "10m read 3 topics & save 2 climbing posts (<2h), then 10m drafting Post #1 with 5 candidate hooks.",
  },
  {
    key: "lunch" as const,
    label: "Block 2 · Lunch (20m)",
    description:
      "5m finish Post #2, 5m quote 1 moving train with a clear side, then 10m answering early replies.",
  },
  {
    key: "evening" as const,
    label: "Block 3 · Evening (20m)",
    description:
      "10m leave 5 standalone replies under bigger accounts, 5m log daily snapshot, 5m save 3 lines for tomorrow.",
  },
] as const;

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
  slotId,
  checked,
  isPending,
  onToggleSlot,
}: {
  readonly slotId: DailySlotId;
  readonly checked: boolean;
  readonly isPending: boolean;
  readonly onToggleSlot: (slotKey: SlotFieldKey, checked: boolean) => void;
}) {
  const slot = SIXTY_MINUTE_SCHEDULE.find((item) => item.id === slotId);
  const slotKey = SLOT_ID_TO_KEY[slotId];
  const handleChange = useCallback(
    (next: CheckedState) => {
      onToggleSlot(slotKey, next === true);
    },
    [onToggleSlot, slotKey],
  );
  if (slot === undefined) {
    return null;
  }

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
      <span className="tnum shrink-0 rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-bold text-[#0f172a]">
        {String(slot.minutes)}m
      </span>
    </div>
  );
}

export interface BlockSectionProps {
  readonly block: (typeof BLOCK_META)[number];
  readonly checked: boolean;
  readonly slots: DailySprintSlots;
  readonly isPending: boolean;
  readonly onToggleBlock: (checked: CheckedState) => void;
  readonly onToggleSlot: (slotKey: SlotFieldKey, checked: boolean) => void;
}

export function BlockSection(p: BlockSectionProps) {
  const slotIds = BLOCK_SLOTS[p.block.key];
  const opensAudition =
    TWENTY_TWENTY_TWENTY_BLOCKS.find((item) => item.block === p.block.key)
      ?.opensTwoHourAuditionWindow === true;
  const rowClass = p.checked
    ? "space-y-3 bg-[#f0fdf4]/50 px-5 py-4 transition-colors duration-150"
    : "space-y-3 px-5 py-4 transition-colors duration-150 hover:bg-[#eff4ff]/45";

  return (
    <div className={rowClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <CheckboxField
          checked={p.checked}
          className="flex min-w-0 flex-1 items-start gap-3"
          description={p.block.description}
          disabled={p.isPending}
          label={p.block.label}
          onCheckedChange={p.onToggleBlock}
        />
        <span
          className={
            opensAudition
              ? "shrink-0 rounded-full border border-[#1e5bff]/40 bg-[#eff4ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1548cc]"
              : "shrink-0 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
          }
        >
          {opensAudition ? "Opens 2h Audition" : "Wrap & Log"}
        </span>
      </div>
      <div className="space-y-2 pl-7">
        {slotIds.map((slotId) => (
          <SprintSlotItem
            key={slotId}
            checked={p.slots[SLOT_ID_TO_KEY[slotId]]}
            isPending={p.isPending}
            onToggleSlot={p.onToggleSlot}
            slotId={slotId}
          />
        ))}
      </div>
    </div>
  );
}
