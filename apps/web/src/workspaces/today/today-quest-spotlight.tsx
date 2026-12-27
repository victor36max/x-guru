import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { QuestDayDefinition, QuestDayStatus, QuestWorkspace } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  PORCELAIN_INPUT,
  SparkleAgentIcon,
} from "../../components/ui";
import { type QuestDayRecordDto, buildQuestSpotlightAgentPrompt, useAskAgent } from "../../lib";

type WorkspacePath = "/" | "/studio" | "/radar" | "/vault" | "/lab";

const WORKSPACE_ROUTE: Readonly<Record<QuestWorkspace, WorkspacePath>> = {
  today: "/",
  studio: "/studio",
  radar: "/radar",
  vault: "/vault",
  lab: "/lab",
};

const WORKSPACE_LABEL: Readonly<Record<QuestWorkspace, string>> = {
  today: "Today",
  studio: "Studio",
  radar: "Radar & Rooms",
  vault: "Vault",
  lab: "Lab",
};

export function MissionToolLink({
  def,
  primary,
}: {
  readonly def: QuestDayDefinition;
  readonly primary?: boolean;
}) {
  const path = WORKSPACE_ROUTE[def.workspace];
  const label =
    def.workspace === "today"
      ? `Jump to ${def.toolHint}`
      : `Open ${def.toolHint} (${WORKSPACE_LABEL[def.workspace]})`;
  const btnClass = primary === true ? BTN_PRIMARY : BTN_PORCELAIN_SECONDARY;

  if (def.day === 25) {
    return (
      <a className={btnClass} href="#self-quote-nudges">
        <span>{label}</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </a>
    );
  }
  return (
    <Link className={btnClass} to={path}>
      <span>{label}</span>
      <ArrowRightIcon className="h-3.5 w-3.5" />
    </Link>
  );
}

function MissionNoteForm({
  day,
  noteDraft,
  isPending,
  onDraftChange,
  onSubmit,
}: {
  readonly day: number;
  readonly noteDraft: string;
  readonly isPending: boolean;
  readonly onDraftChange: (value: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={onSubmit}>
      <Field className="min-w-0 flex-1">
        <FieldLabel className="sr-only">Mission evidence or note</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onDraftChange}
          placeholder={`Optional note for Day ${String(day)} (link, learning, or result)…`}
          value={noteDraft}
        />
      </Field>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={isPending}
        focusableWhenDisabled
        type="submit"
      >
        Save Note
      </Button>
    </form>
  );
}

function ActiveMissionActions({
  nextDay,
  isInProgress,
  isPending,
  onMarkActive,
  onMarkDone,
  onAskAgent,
}: {
  readonly nextDay: QuestDayDefinition;
  readonly isInProgress: boolean;
  readonly isPending: boolean;
  readonly onMarkActive: () => void;
  readonly onMarkDone: () => void;
  readonly onAskAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MissionToolLink def={nextDay} primary />
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid="quest-spotlight-ask-agent-btn"
        onClick={onAskAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent</span>
      </Button>
      {isInProgress ? null : (
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={isPending}
          focusableWhenDisabled
          onClick={onMarkActive}
        >
          Start Day {String(nextDay.day)}
        </Button>
      )}
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={isPending}
        focusableWhenDisabled
        onClick={onMarkDone}
      >
        Complete Day {String(nextDay.day)}
      </Button>
    </div>
  );
}

function ActiveMissionDetails({
  nextDay,
  savedNotes,
  isInProgress,
  isPending,
  onMarkActive,
  onMarkDone,
  onAskAgent,
}: {
  readonly nextDay: QuestDayDefinition;
  readonly savedNotes: string;
  readonly isInProgress: boolean;
  readonly isPending: boolean;
  readonly onMarkActive: () => void;
  readonly onMarkDone: () => void;
  readonly onAskAgent: () => void;
}) {
  const targetLabel = nextDay.dailyPostTarget === 1 ? "post" : "posts";
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tnum rounded-full border border-[#1e5bff] bg-[#1e5bff] px-2.5 py-0.5 text-[11px] font-bold text-white">
            Day {String(nextDay.day)} of 30
          </span>
          <span className="text-[12px] font-semibold text-[#1548cc]">{nextDay.phaseLabel}</span>
          <span className="tnum text-[12px] text-[#475569]">
            Target: {String(nextDay.dailyPostTarget)} {targetLabel}/day
          </span>
        </div>
        <p className="max-w-[68ch] text-[15px] font-bold leading-[1.45] text-[#0f172a]">
          {nextDay.task}
        </p>
        {savedNotes.length > 0 ? (
          <p className="text-[12px] text-[#334155]">Saved note: {savedNotes}</p>
        ) : null}
      </div>
      <ActiveMissionActions
        isInProgress={isInProgress}
        isPending={isPending}
        nextDay={nextDay}
        onAskAgent={onAskAgent}
        onMarkActive={onMarkActive}
        onMarkDone={onMarkDone}
      />
    </div>
  );
}

export interface ActiveMissionSpotlightProps {
  readonly nextDay: QuestDayDefinition | undefined;
  readonly record: QuestDayRecordDto | undefined;
  readonly isPending: boolean;
  readonly onUpdateDay: (dayNumber: number, status: QuestDayStatus, notes?: string | null) => void;
}

function useSpotlightHandlers(p: ActiveMissionSpotlightProps) {
  const [noteDraft, setNoteDraft] = useState("");
  const dayNum = p.nextDay?.day ?? 30;
  const onMarkDone = useCallback(() => {
    const note = noteDraft.trim().length > 0 ? noteDraft.trim() : (p.record?.notes ?? null);
    p.onUpdateDay(dayNum, "completed", note);
    setNoteDraft("");
  }, [dayNum, noteDraft, p]);
  const onMarkActive = useCallback(() => {
    p.onUpdateDay(dayNum, "in_progress", p.record?.notes ?? null);
  }, [dayNum, p]);
  const onSaveNoteSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = noteDraft.trim();
      if (trimmed.length === 0) {
        return;
      }
      p.onUpdateDay(dayNum, p.record?.status ?? "in_progress", trimmed);
      setNoteDraft("");
    },
    [dayNum, noteDraft, p],
  );
  return { noteDraft, setNoteDraft, onMarkDone, onMarkActive, onSaveNoteSubmit };
}

function QuestCompleteBanner() {
  return (
    <div className="border-b border-[#cbd5e1] bg-[#f0fdf4] px-5 py-4">
      <p className="text-[14px] font-bold text-[#125c28]">
        All 30 stations completed — Month 1 Zero-to-Traction roadmap done
      </p>
      <p className="mt-1 text-[13px] text-[#0f172a]">
        Move to Month 2 series building and Month 3 winner scaling below. Protect your winning shape
        and do not start a side podcast.
      </p>
    </div>
  );
}

export function ActiveMissionSpotlight(props: ActiveMissionSpotlightProps) {
  const { askAgent } = useAskAgent();
  const h = useSpotlightHandlers(props);
  const handleAskQuestAgent = useCallback(() => {
    const day = props.nextDay;
    if (day === undefined) return;
    askAgent(
      buildQuestSpotlightAgentPrompt({
        day: day.day,
        phaseLabel: day.phaseLabel,
        task: day.task,
        workspace: day.workspace,
      }),
    );
  }, [askAgent, props.nextDay]);

  if (props.nextDay === undefined) return <QuestCompleteBanner />;
  return (
    <div
      className="space-y-3 border-b border-[#cbd5e1] bg-[#eff4ff] px-5 py-4"
      data-testid="active-quest-spotlight"
    >
      <ActiveMissionDetails
        isInProgress={props.record?.status === "in_progress"}
        isPending={props.isPending}
        nextDay={props.nextDay}
        onAskAgent={handleAskQuestAgent}
        onMarkActive={h.onMarkActive}
        onMarkDone={h.onMarkDone}
        savedNotes={props.record?.notes ?? ""}
      />
      <MissionNoteForm
        day={props.nextDay.day}
        isPending={props.isPending}
        noteDraft={h.noteDraft}
        onDraftChange={h.setNoteDraft}
        onSubmit={h.onSaveNoteSubmit}
      />
    </div>
  );
}
