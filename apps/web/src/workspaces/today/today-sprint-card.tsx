import { Link } from "@tanstack/react-router";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import type { QuestProgressSummary } from "@x-guru/core";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  PORCELAIN_CARD,
  SKELETON_PORCELAIN,
} from "../../components/ui";
import type { DailySprintDto } from "../../lib";

const SPRINT_ROW_CLASS =
  "flex items-start gap-3 px-5 py-4 transition-colors duration-150 hover:bg-[#eff4ff]";

function SprintQuestFooter({
  questSummary,
}: {
  readonly questSummary: QuestProgressSummary | undefined;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f1f5f9] px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-[#475569]">
          Active Quest Station (Day {String(questSummary?.nextDay?.day ?? 1)})
        </p>
        <p className="mt-0.5 text-[14px] font-bold text-[#0f172a]">
          {questSummary?.nextDay?.task ?? "Write your four lines. Post them. Pin them."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link className={BTN_PORCELAIN_SECONDARY} to="/settings">
          2h Windows
        </Link>
        <Link className={BTN_PRIMARY} to="/studio">
          Start Writing
        </Link>
      </div>
    </div>
  );
}

function SprintBlocksBody(props: {
  readonly sprint: DailySprintDto;
  readonly questSummary: QuestProgressSummary | undefined;
  readonly isPending: boolean;
  readonly onToggleBlock1: (checked: CheckedState) => void;
  readonly onToggleBlock2: (checked: CheckedState) => void;
  readonly onToggleBlock3: (checked: CheckedState) => void;
}) {
  return (
    <div className="divide-y divide-[#cbd5e1]">
      <CheckboxField
        checked={props.sprint.block1Completed}
        className={SPRINT_ROW_CLASS}
        description="10m read 3 topics & save 2 climbing posts (<2h), then 10m drafting Post #1 with 5 candidate hooks."
        disabled={props.isPending}
        label="Block 1 · Morning (20m)"
        onCheckedChange={props.onToggleBlock1}
      />
      <CheckboxField
        checked={props.sprint.block2Completed}
        className={SPRINT_ROW_CLASS}
        description="5m finish Post #2, 5m quote 1 moving train with a clear side, then 10m answering early replies."
        disabled={props.isPending}
        label="Block 2 · Lunch (20m)"
        onCheckedChange={props.onToggleBlock2}
      />
      <CheckboxField
        checked={props.sprint.block3Completed}
        className={SPRINT_ROW_CLASS}
        description="10m leave 5 standalone replies under bigger accounts, 5m log daily snapshot, 5m save 3 lines for tomorrow."
        disabled={props.isPending}
        label="Block 3 · Evening (20m)"
        onCheckedChange={props.onToggleBlock3}
      />
      <SprintQuestFooter questSummary={props.questSummary} />
    </div>
  );
}

export interface TodaySprintCardProps {
  readonly sprint: DailySprintDto | undefined;
  readonly questSummary: QuestProgressSummary | undefined;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly onToggleBlock1: (checked: CheckedState) => void;
  readonly onToggleBlock2: (checked: CheckedState) => void;
  readonly onToggleBlock3: (checked: CheckedState) => void;
}

export function TodaySprintCard(props: TodaySprintCardProps) {
  const { sprint, questSummary, isLoading, isPending } = props;
  const completedBlocks =
    (sprint?.block1Completed === true ? 1 : 0) +
    (sprint?.block2Completed === true ? 1 : 0) +
    (sprint?.block3Completed === true ? 1 : 0);

  return (
    <section aria-label="60-Minute Daily Sprint" className={PORCELAIN_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            60-Minute Daily Sprint (20 / 20 / 20)
          </h2>
          <p className="text-[12px] text-[#475569]">
            Three focused blocks around builder work — then close X.
          </p>
        </div>
        <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#0f172a]">
          {String(completedBlocks)} / 3 blocks
        </span>
      </div>
      {isLoading || sprint === undefined ? (
        <div className="space-y-3 p-5">
          <div className={`h-14 w-full ${SKELETON_PORCELAIN}`} />
          <div className={`h-14 w-full ${SKELETON_PORCELAIN}`} />
          <div className={`h-14 w-full ${SKELETON_PORCELAIN}`} />
        </div>
      ) : (
        <SprintBlocksBody
          isPending={isPending}
          onToggleBlock1={props.onToggleBlock1}
          onToggleBlock2={props.onToggleBlock2}
          onToggleBlock3={props.onToggleBlock3}
          questSummary={questSummary}
          sprint={sprint}
        />
      )}
    </section>
  );
}
