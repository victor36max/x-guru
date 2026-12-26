import { AI_PROMPT_TEMPLATES, type AiPromptId } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { useCallback, useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../../components/ui";
import type { StudioContextPromptResponseDto } from "../../../lib";

const PROMPT_TOGGLE_CLASS =
  "cursor-pointer rounded-[6px] border border-[#24345e] bg-[#111b3e] px-3 py-2 text-left text-[12px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-pressed:border-[#1e5bff] data-pressed:bg-[#1e5bff] data-pressed:font-bold data-pressed:text-white";

export function PromptPickerGroup({
  selectedKind,
  onSelectKind,
}: {
  readonly selectedKind: AiPromptId;
  readonly onSelectKind: (id: AiPromptId) => void;
}) {
  const selectedValues = useMemo<AiPromptId[]>(() => [selectedKind], [selectedKind]);
  const handleValueChange = useCallback(
    (next: AiPromptId[]) => {
      const first = next[0];
      if (first !== undefined) {
        onSelectKind(first);
      }
    },
    [onSelectKind],
  );
  return (
    <ToggleGroup
      aria-label="Ch 16 analysis prompts"
      className="grid grid-cols-2 gap-2"
      deselectable={false}
      onValueChange={handleValueChange}
      value={selectedValues}
    >
      {AI_PROMPT_TEMPLATES.map((tpl) => (
        <Toggle
          key={tpl.id}
          className={PROMPT_TOGGLE_CLASS}
          data-testid={`prompt-tab-${tpl.id}`}
          value={tpl.id}
        >
          <span className="tnum mr-1.5 opacity-80">#{String(tpl.number)}</span>
          {tpl.title}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

function HookAttackInput({
  firstLineInput,
  setFirstLineInput,
  activeFirstLine,
  onSyncFromComposer,
}: {
  readonly firstLineInput: string;
  readonly setFirstLineInput: (v: string) => void;
  readonly activeFirstLine: string;
  readonly onSyncFromComposer: () => void;
}) {
  return (
    <div className="space-y-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>First Line to Red-Team</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={setFirstLineInput}
          placeholder="Paste Line 1 of your draft..."
          value={firstLineInput}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Asks for 10 rude reasons a tired stranger would scroll past your hook.
        </FieldDescription>
      </Field>
      {activeFirstLine.length > 0 ? (
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onSyncFromComposer}>
          Pull Current Composer Line 1
        </Button>
      ) : null}
    </div>
  );
}

function PromptTextareaBlock({
  label,
  value,
  onValueChange,
  placeholder,
}: {
  readonly label: string;
  readonly value: string;
  readonly onValueChange: (v: string) => void;
  readonly placeholder: string;
}) {
  return (
    <Field className="space-y-1">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{label}</FieldLabel>
      <Textarea
        className={`${PORCELAIN_TEXTAREA} min-h-[88px]`}
        onValueChange={onValueChange}
        placeholder={placeholder}
        value={value}
      />
    </Field>
  );
}

export interface PromptContextInputsProps {
  readonly selectedKind: AiPromptId;
  readonly popularPostsText: string;
  readonly setPopularPostsText: (v: string) => void;
  readonly popularOpinionsText: string;
  readonly setPopularOpinionsText: (v: string) => void;
  readonly firstLineInput: string;
  readonly setFirstLineInput: (v: string) => void;
  readonly activeFirstLine: string;
  readonly onSyncFromComposer: () => void;
}

export function PromptContextInputs(props: PromptContextInputsProps) {
  if (props.selectedKind === "finding_argument") {
    return (
      <PromptTextareaBlock
        label="Popular Posts & Replies in Your Topic (one per line)"
        onValueChange={props.setPopularPostsText}
        placeholder="Paste up to 20 posts/replies people are arguing about..."
        value={props.popularPostsText}
      />
    );
  }
  if (props.selectedKind === "finding_angle") {
    return (
      <PromptTextareaBlock
        label="Popular Opinions in Your Topic (auto-pairs with SQLite Life Interview)"
        onValueChange={props.setPopularOpinionsText}
        placeholder="e.g. Everyone says you need cloud microservices from Day 1"
        value={props.popularOpinionsText}
      />
    );
  }
  if (props.selectedKind === "attacking_hook") {
    return (
      <HookAttackInput
        activeFirstLine={props.activeFirstLine}
        firstLineInput={props.firstLineInput}
        onSyncFromComposer={props.onSyncFromComposer}
        setFirstLineInput={props.setFirstLineInput}
      />
    );
  }
  return (
    <p className="rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px] text-[#334155]">
      Auto-injects up to your last 100 published posts (views, bookmarks, follows) from SQLite.
    </p>
  );
}

function PromptCompletionBox({
  completion,
}: {
  readonly completion: NonNullable<StudioContextPromptResponseDto["completion"]>;
}) {
  return (
    <div
      className={
        completion.ok
          ? "rounded-[6px] border border-[#22b14c] bg-[#080e24] p-3 text-[12px] text-[#dbe4f5]"
          : "rounded-[6px] border border-[#ffc20e] bg-[#080e24] p-3 text-[12px] text-[#fde047]"
      }
      data-testid="prompt-byok-completion"
    >
      {completion.ok ? (
        <div className="space-y-1.5">
          <p className="font-bold text-[#86efac]">
            BYOK Analysis ({completion.provider ?? "LLM"} · {completion.model ?? "default"})
          </p>
          <p className="whitespace-pre-wrap">{completion.content}</p>
          <p
            className="border-t border-[#24345e] pt-1.5 text-[11px] font-semibold text-[#fde047]"
            data-testid="prompt-byok-qa-reminder"
          >
            Ch 16 QA (~2% / every 50th chart): Verify every number and fact above before using it —
            your name is on it.
          </p>
        </div>
      ) : (
        <p>
          BYOK not executed ({completion.mode ?? "unconfigured"}):{" "}
          {completion.error ??
            "Configure a BYOK key in Settings or copy the prompt above into your coding agent."}
        </p>
      )}
    </div>
  );
}

export function PromptResultCard({ result }: { readonly result: StudioContextPromptResponseDto }) {
  return (
    <div
      className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-4"
      data-testid="prompt-drawer-result"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#f8fafc]">Ready Prompt · {result.pack.title}</h3>
        <span className="tnum text-[11px] font-semibold text-[#94a3b8]">
          {Object.entries(result.pack.contextSummary)
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(" · ")}
        </span>
      </div>
      <pre className="max-h-56 overflow-auto rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px] leading-[1.5] whitespace-pre-wrap text-[#dbe4f5]">
        {result.pack.promptText}
      </pre>
      {result.completion === undefined ? null : (
        <PromptCompletionBox completion={result.completion} />
      )}
    </div>
  );
}
