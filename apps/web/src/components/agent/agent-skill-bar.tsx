import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Toggle } from "@ui-sdk/react/toggle";
import { useCallback, useMemo } from "react";
import type { Ch16QuickActionDto, RobotSkillSummaryDto } from "../../lib";
import { ChevronDownIcon } from "../icons";

function QuickActionChip({
  action,
  disabled,
  onRun,
}: {
  readonly action: Ch16QuickActionDto;
  readonly disabled: boolean;
  readonly onRun: (action: Ch16QuickActionDto) => void;
}) {
  const handleClick = useCallback(() => {
    onRun(action);
  }, [action, onRun]);
  return (
    <Button
      className="rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-1 text-[11px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#1e5bff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45"
      data-testid={`ch16-chip-${action.id}`}
      disabled={disabled}
      onClick={handleClick}
      title={action.description}
    >
      {action.label}
    </Button>
  );
}

const ROBOT_PILL_CLS =
  "cursor-pointer rounded-[4px] border border-[#24345e] bg-[#080e24] px-2 py-1 text-[11px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45 data-pressed:border-[#1e5bff] data-pressed:bg-[#1e5bff] data-pressed:font-bold data-pressed:text-white";

function RobotSkillPill({
  skill,
  active,
  disabled,
  onSelect,
}: {
  readonly skill: RobotSkillSummaryDto;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly onSelect: (skill: RobotSkillSummaryDto) => void;
}) {
  const handlePressedChange = useCallback(() => {
    onSelect(skill);
  }, [onSelect, skill]);
  return (
    <Toggle
      className={ROBOT_PILL_CLS}
      data-testid={`robot-skill-${skill.id}`}
      disabled={disabled}
      onPressedChange={handlePressedChange}
      pressed={active}
      title={skill.description}
    >
      {skill.slashCommand}
    </Toggle>
  );
}

function RobotsDisclosure({
  skills,
  activeSkillId,
  disabled,
  onSelectSkill,
}: {
  readonly skills: readonly RobotSkillSummaryDto[];
  readonly activeSkillId: string | null;
  readonly disabled: boolean;
  readonly onSelectSkill: (skill: RobotSkillSummaryDto) => void;
}) {
  if (skills.length === 0) return null;
  return (
    <Collapsible>
      <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#94a3b8] hover:text-[#f8fafc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
        <ChevronDownIcon className="h-3.5 w-3.5 transition-transform duration-150 group-data-open:rotate-180" />
        <span>10 Robots ({String(skills.length)} slash skills)</span>
      </CollapsibleTrigger>
      <CollapsiblePanel className="mt-2 flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <RobotSkillPill
            key={skill.id}
            active={activeSkillId === skill.id}
            disabled={disabled}
            onSelect={onSelectSkill}
            skill={skill}
          />
        ))}
      </CollapsiblePanel>
    </Collapsible>
  );
}

export function AgentSkillLauncherBar({
  skills,
  quickActions,
  activeSkillId,
  disabled,
  onSelectSkill,
  onRunQuickAction,
}: {
  readonly skills: readonly RobotSkillSummaryDto[];
  readonly quickActions: readonly Ch16QuickActionDto[];
  readonly activeSkillId: string | null;
  readonly disabled: boolean;
  readonly onSelectSkill: (skill: RobotSkillSummaryDto) => void;
  readonly onRunQuickAction: (action: Ch16QuickActionDto) => void;
}) {
  if (skills.length === 0 && quickActions.length === 0) return null;
  return (
    <div
      className="space-y-2 border-b border-[#24345e] bg-[#080e24] px-4 py-2.5"
      data-testid="agent-skill-launcher"
    >
      {quickActions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold tracking-[0.05em] text-[#94a3b8] uppercase">
            Ch 16
          </span>
          {quickActions.map((action) => (
            <QuickActionChip
              key={action.id}
              action={action}
              disabled={disabled}
              onRun={onRunQuickAction}
            />
          ))}
        </div>
      ) : null}
      <RobotsDisclosure
        activeSkillId={activeSkillId}
        disabled={disabled}
        onSelectSkill={onSelectSkill}
        skills={skills}
      />
    </div>
  );
}

function SlashSkillItem({
  skill,
  onPick,
}: {
  readonly skill: RobotSkillSummaryDto;
  readonly onPick: (skill: RobotSkillSummaryDto) => void;
}) {
  const handleClick = useCallback(() => {
    onPick(skill);
  }, [onPick, skill]);
  return (
    <li>
      <Button
        className="flex w-full items-start justify-between gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-[#f8fafc] hover:bg-[#1e5bff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
        onClick={handleClick}
      >
        <span className="shrink-0 font-mono font-bold text-[#93c5fd]">{skill.slashCommand}</span>
        <span className="min-w-0 flex-1 truncate text-[#dbe4f5]">{skill.description}</span>
      </Button>
    </li>
  );
}

export function SlashCommandMenu({
  inputText,
  skills,
  onPickSkill,
}: {
  readonly inputText: string;
  readonly skills: readonly RobotSkillSummaryDto[];
  readonly onPickSkill: (skill: RobotSkillSummaryDto) => void;
}) {
  const trimmed = inputText.trimStart();
  const matches = useMemo(() => {
    if (!trimmed.startsWith("/") || trimmed.includes(" ")) return [];
    const query = trimmed.slice(1).toLowerCase();
    return skills.filter(
      (s) =>
        s.slashCommand.slice(1).toLowerCase().includes(query) ||
        s.id.toLowerCase().includes(query) ||
        s.description.toLowerCase().includes(query),
    );
  }, [skills, trimmed]);

  if (matches.length === 0) return null;
  return (
    <div
      className="max-h-44 overflow-y-auto rounded-[6px] border border-[#1e5bff] bg-[#080e24] p-1"
      data-testid="agent-slash-menu"
    >
      <p className="px-2 py-1 text-[10px] font-bold tracking-[0.05em] text-[#94a3b8] uppercase">
        Select Robot Skill
      </p>
      <ul className="space-y-0.5">
        {matches.map((skill) => (
          <SlashSkillItem key={skill.id} onPick={onPickSkill} skill={skill} />
        ))}
      </ul>
    </div>
  );
}
