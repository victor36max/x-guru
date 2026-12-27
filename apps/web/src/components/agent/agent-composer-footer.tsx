import { Button } from "@ui-sdk/react/button";
import { Textarea } from "@ui-sdk/react/textarea";
import { type KeyboardEvent, type SyntheticEvent, useCallback } from "react";
import type { RobotSkillSummaryDto } from "../../lib";
import { ArrowRightIcon, CloseIcon, StopSquareIcon } from "../icons";
import { ModelPicker, type ModelPickerValue } from "../model-picker";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui-styles";
import { SlashCommandMenu } from "./agent-skill-bar";

function UnconfiguredProviderBanner({
  onNavigateSettings,
}: {
  readonly onNavigateSettings: () => void;
}) {
  return (
    <div
      className="space-y-2.5 rounded-[6px] border border-[#ffc20e] bg-[#111b3e] p-3 text-[#f8fafc]"
      data-testid="ask-agent-unconfigured-provider"
    >
      <div>
        <p className="text-[12px] font-bold text-[#fde07a]">No AI provider connected yet</p>
        <p className="mt-0.5 text-[11.5px] leading-[1.45] text-[#dbe4f5]">
          Sign in with an OAuth subscription (SuperGrok, Claude, ChatGPT, Copilot, OpenRouter), add
          an API key, or connect Ollama / LM Studio.
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="ask-agent-connect-provider"
        onClick={onNavigateSettings}
      >
        <span>Connect AI Provider (Subscription / API Key / Ollama)</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function ActiveSkillPill({
  activeSkill,
  onClearSkill,
}: {
  readonly activeSkill: RobotSkillSummaryDto | null;
  readonly onClearSkill: () => void;
}) {
  if (activeSkill === null) return null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[#1e5bff] bg-[#111b3e] px-2.5 py-1 text-[11px]">
      <span className="font-semibold text-[#bfdbfe]">
        Robot active: <span className="font-mono text-white">{activeSkill.slashCommand}</span>
      </span>
      <Button
        aria-label="Clear active robot skill"
        className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] text-[#94a3b8] hover:text-white"
        onClick={onClearSkill}
      >
        <CloseIcon className="h-3 w-3" />
      </Button>
    </div>
  );
}

interface ComposerFormRowProps {
  readonly inputText: string;
  readonly isStreaming: boolean;
  readonly isDeleting: boolean;
  readonly canDispatchTurn: boolean;
  readonly onInputChange: (v: string) => void;
  readonly onSubmit: () => void;
  readonly onStop: () => void;
}

function ComposerSubmitBar({
  isStreaming,
  canSend,
  onStop,
}: {
  readonly isStreaming: boolean;
  readonly canSend: boolean;
  readonly onStop: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] font-medium text-[#94a3b8]">
        Agent never auto-posts, auto-replies, or auto-DMs.
      </p>
      {isStreaming ? (
        <Button className={BTN_SECONDARY} data-testid="ask-agent-stop-btn" onClick={onStop}>
          <StopSquareIcon className="h-3.5 w-3.5 text-[#fcc2c7]" />
          <span>Stop</span>
        </Button>
      ) : (
        <Button
          className={BTN_PRIMARY}
          data-testid="ask-agent-send-btn"
          disabled={!canSend}
          type="submit"
        >
          <span>Send</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

function ComposerFormRow(p: ComposerFormRowProps) {
  const { onSubmit } = p;
  const isBusy = p.isStreaming || p.isDeleting;
  const canSend = !isBusy && p.canDispatchTurn && p.inputText.trim().length > 0;
  const handleFormSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (canSend) onSubmit();
    },
    [canSend, onSubmit],
  );
  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (canSend) onSubmit();
      }
    },
    [canSend, onSubmit],
  );
  return (
    <form className="space-y-2" onSubmit={handleFormSubmit}>
      <Textarea
        aria-label="Ask Agent message"
        className="w-full resize-none rounded-[6px] border border-[#24345e] bg-[#111b3e] px-3 py-2 text-[13.5px] leading-[1.5] text-[#f8fafc] placeholder:text-[#94a3b8] focus-visible:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#93c5fd]/40 disabled:opacity-45"
        data-agent-keep-focus="true"
        data-testid="ask-agent-input"
        disabled={isBusy}
        onKeyDown={handleKeyDown}
        onValueChange={p.onInputChange}
        placeholder="Ask about hooks, stories, replies, or type / for a Robot…"
        rows={3}
        value={p.inputText}
      />
      <ComposerSubmitBar canSend={canSend} isStreaming={p.isStreaming} onStop={p.onStop} />
    </form>
  );
}

export interface AgentComposerFooterProps {
  readonly inputText: string;
  readonly onInputChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onStop: () => void;
  readonly isStreaming: boolean;
  readonly isDeleting: boolean;
  readonly noProvidersConfigured: boolean;
  readonly canDispatchTurn: boolean;
  readonly activeSkill: RobotSkillSummaryDto | null;
  readonly onClearSkill: () => void;
  readonly skills: readonly RobotSkillSummaryDto[];
  readonly onPickSlashSkill: (skill: RobotSkillSummaryDto) => void;
  readonly modelValue: ModelPickerValue;
  readonly onModelChange: (next: ModelPickerValue) => void;
  readonly onNavigateSettings: () => void;
}

export function AgentComposerFooter(p: AgentComposerFooterProps) {
  return (
    <div className="shrink-0 space-y-2.5 border-t border-[#24345e] bg-[#080e24] px-4 py-3">
      {p.noProvidersConfigured ? (
        <UnconfiguredProviderBanner onNavigateSettings={p.onNavigateSettings} />
      ) : (
        <ModelPicker
          compact
          disabled={p.isStreaming || p.isDeleting}
          label="Agent Model"
          onChange={p.onModelChange}
          persistDefaults={false}
          showConfigureLink={false}
          surface="enamel"
          value={p.modelValue}
        />
      )}
      <SlashCommandMenu
        inputText={p.inputText}
        onPickSkill={p.onPickSlashSkill}
        skills={p.skills}
      />
      <ActiveSkillPill activeSkill={p.activeSkill} onClearSkill={p.onClearSkill} />
      <ComposerFormRow
        canDispatchTurn={p.canDispatchTurn}
        inputText={p.inputText}
        isDeleting={p.isDeleting}
        isStreaming={p.isStreaming}
        onInputChange={p.onInputChange}
        onStop={p.onStop}
        onSubmit={p.onSubmit}
      />
    </div>
  );
}
