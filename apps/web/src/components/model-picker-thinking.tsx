import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useMemo } from "react";
import type { ModelSummaryDto, ThinkingLevel } from "../lib/ai-types";
import { CheckIcon, ChevronDownIcon } from "./icons";
import {
  type ProviderAuthBadge,
  THINKING_LABELS,
  badgeClassesForTone,
  formatContextWindow,
} from "./model-picker-helpers";
import {
  FIELD_LABEL_PORCELAIN,
  SELECT_CONTENT_PORCELAIN,
  SELECT_ITEM_PORCELAIN,
  SELECT_TRIGGER_PORCELAIN,
} from "./ui-styles";

const ENAMEL_TRIGGER =
  "flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-left text-[13px] text-[#f8fafc] transition-colors duration-150 hover:border-[#4c7eff] focus-visible:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#93c5fd]/40 disabled:cursor-not-allowed disabled:opacity-45";
const ITEM_ENAMEL =
  "flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-2.5 py-2 text-[13px] text-[#f8fafc] outline-none data-highlighted:bg-[#1e5bff] data-highlighted:text-white data-selected:font-bold";
const SHEET_CONTENT_MODIFIERS =
  "data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:border-x-0 data-[presentation=sheet]:border-b-0";
const ENAMEL_CONTENT = `z-50 rounded-[6px] border border-[#1e5bff] bg-[#080e24] p-1 text-[#f8fafc] ${SHEET_CONTENT_MODIFIERS}`;
const PORCELAIN_CONTENT = `${SELECT_CONTENT_PORCELAIN} z-50 ${SHEET_CONTENT_MODIFIERS}`;

export interface ThinkingLevelSelectorProps {
  readonly allowedLevels: readonly ThinkingLevel[];
  readonly value: ThinkingLevel;
  readonly disabled: boolean;
  readonly surface: "porcelain" | "enamel";
  readonly onChange: (next: string | null) => void;
}

export function ThinkingLevelSelector(p: ThinkingLevelSelectorProps) {
  const items = useMemo(
    () => p.allowedLevels.map((lvl) => ({ value: lvl, label: THINKING_LABELS[lvl] })),
    [p.allowedLevels],
  );
  const isEnamel = p.surface === "enamel";
  const labelClass = isEnamel
    ? "block text-[12px] font-semibold tracking-[0.03em] text-[#dbe4f5]"
    : FIELD_LABEL_PORCELAIN;
  const contentClass = isEnamel ? ENAMEL_CONTENT : PORCELAIN_CONTENT;
  const itemClass = isEnamel ? ITEM_ENAMEL : SELECT_ITEM_PORCELAIN;
  const checkClass = isEnamel ? "h-3.5 w-3.5 text-white" : "h-3.5 w-3.5 text-[#1e5bff]";

  return (
    <Field className="space-y-1.5">
      <FieldLabel className={labelClass}>Thinking Level</FieldLabel>
      <Select
        disabled={p.disabled}
        items={items}
        onValueChange={p.onChange}
        presentation="auto"
        value={p.value}
      >
        <SelectTrigger
          className={isEnamel ? ENAMEL_TRIGGER : SELECT_TRIGGER_PORCELAIN}
          data-testid="thinking-level-trigger"
        >
          <SelectValue />
          <ChevronDownIcon
            className={isEnamel ? "h-4 w-4 text-[#94a3b8]" : "h-4 w-4 text-[#475569]"}
          />
        </SelectTrigger>
        <SelectContent className={contentClass}>
          {items.map((item) => (
            <SelectItem key={item.value} className={itemClass} value={item.value}>
              <span>{item.label}</span>
              <SelectItemIndicator>
                <CheckIcon className={checkClass} />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function SelectedProviderSummary({
  selectedModel,
  selectedProviderName,
  badge,
  surface,
}: {
  readonly selectedModel: ModelSummaryDto;
  readonly selectedProviderName: string;
  readonly badge: ProviderAuthBadge;
  readonly surface: "porcelain" | "enamel";
}) {
  const mutedClass =
    surface === "enamel" ? "text-[12px] text-[#94a3b8]" : "text-[12px] text-[#475569]";
  return (
    <div
      className="flex flex-wrap items-center gap-2 pt-0.5"
      data-testid="model-picker-selected-meta"
    >
      <span
        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClassesForTone(badge.tone, surface)}`}
      >
        {selectedProviderName} · {badge.label}
      </span>
      <span className={`tnum ${mutedClass}`}>
        {formatContextWindow(selectedModel.contextWindow)} context · max{" "}
        {formatContextWindow(selectedModel.maxTokens)} out
      </span>
    </div>
  );
}
