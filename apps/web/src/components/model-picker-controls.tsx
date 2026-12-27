import { Link } from "@tanstack/react-router";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { Fragment, useMemo } from "react";
import type { ModelSummaryDto } from "../lib/ai-types";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "./icons";
import {
  type GroupedProviderModels,
  badgeClassesForTone,
  encodeModelKey,
  formatContextWindow,
} from "./model-picker-helpers";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SELECT_ITEM_PORCELAIN,
  SKELETON_ENAMEL,
  SKELETON_PORCELAIN,
} from "./ui-styles";

const AI_PROVIDERS_TAB_SEARCH = { tab: "ai-providers" } as const;
const ENAMEL_INPUT =
  "w-full rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[13px] text-[#f8fafc] placeholder:text-[#94a3b8] transition-colors duration-150 focus-visible:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#93c5fd]/40 disabled:cursor-not-allowed disabled:opacity-45";
const POPUP_PORCELAIN =
  "z-50 max-h-[min(360px,var(--available-height,360px))] w-[min(92vw,max(var(--anchor-width,320px),320px))] overflow-hidden rounded-[8px] border border-[#24345e] bg-white text-[#0f172a] data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:border-x-0 data-[presentation=sheet]:border-b-0";
const POPUP_ENAMEL =
  "z-50 max-h-[min(360px,var(--available-height,360px))] w-[min(92vw,max(var(--anchor-width,320px),320px))] overflow-hidden rounded-[8px] border border-[#1e5bff] bg-[#080e24] text-[#f8fafc] data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:border-x-0 data-[presentation=sheet]:border-b-0";
const ITEM_ENAMEL =
  "flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-2.5 py-2 text-[13px] text-[#f8fafc] outline-none data-highlighted:bg-[#1e5bff] data-highlighted:text-white data-selected:font-bold";
const TRIGGER_ENAMEL =
  "inline-flex shrink-0 items-center justify-center rounded-[6px] border border-[#24345e] bg-[#111b3e] px-2.5 text-[#dbe4f5] hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45";
const TRIGGER_PORCELAIN =
  "inline-flex shrink-0 items-center justify-center rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 text-[#475569] hover:border-[#1e5bff] hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] disabled:opacity-45";

export function ModelPickerEmptyState({
  surface,
  showConfigureLink,
}: {
  readonly surface: "porcelain" | "enamel";
  readonly showConfigureLink: boolean;
}) {
  const isEnamel = surface === "enamel";
  const boxClass = isEnamel
    ? "flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[#dbe4f5]"
    : "flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[#0f172a]";

  return (
    <div className={boxClass} data-testid="model-picker-empty">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[13px] font-bold">No AI provider configured yet</p>
        <p className={isEnamel ? "text-[12px] text-[#94a3b8]" : "text-[12px] text-[#475569]"}>
          Connect an OAuth subscription, API key, or local Ollama endpoint to unlock Ask Agent
          models. Deterministic linters and charts remain available offline.
        </p>
      </div>
      {showConfigureLink ? (
        <Link className={BTN_PRIMARY} search={AI_PROVIDERS_TAB_SEARCH} to="/settings">
          Add AI Provider
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

export function ModelPickerSkeleton({ surface }: { readonly surface: "porcelain" | "enamel" }) {
  const bar = surface === "enamel" ? SKELETON_ENAMEL : SKELETON_PORCELAIN;
  return (
    <div className="space-y-2" data-testid="model-picker-loading">
      <div className={`h-4 w-28 ${bar}`} />
      <div className={`h-10 w-full ${bar}`} />
    </div>
  );
}

function ModelComboboxOption({
  model,
  providerName,
  surface,
}: {
  readonly model: ModelSummaryDto;
  readonly providerName: string;
  readonly surface: "porcelain" | "enamel";
}) {
  const key = encodeModelKey(model.provider, model.id);
  const keywords = useMemo(
    () => [model.id, model.provider, providerName, model.api, model.reasoning ? "reasoning" : ""],
    [model.api, model.id, model.provider, model.reasoning, providerName],
  );
  const isEnamel = surface === "enamel";

  return (
    <ComboboxItem
      className={isEnamel ? ITEM_ENAMEL : SELECT_ITEM_PORCELAIN}
      keywords={keywords}
      label={model.name}
      value={key}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{model.name}</div>
        <div
          className={`flex flex-wrap items-center gap-2 tnum text-[11px] ${isEnamel ? "text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]" : "text-[#475569]"}`}
        >
          <span className="truncate">{model.id}</span>
          <span>{formatContextWindow(model.contextWindow)} ctx</span>
          {model.reasoning ? <span>Reasoning</span> : null}
        </div>
      </div>
      <ComboboxItemIndicator>
        <CheckIcon
          className={
            isEnamel ? "h-3.5 w-3.5 shrink-0 text-white" : "h-3.5 w-3.5 shrink-0 text-[#1e5bff]"
          }
        />
      </ComboboxItemIndicator>
    </ComboboxItem>
  );
}

function ModelComboboxGroups({
  groups,
  surface,
}: {
  readonly groups: readonly GroupedProviderModels[];
  readonly surface: "porcelain" | "enamel";
}) {
  const isEnamel = surface === "enamel";
  const sepClass = isEnamel ? "my-1 h-px bg-[#24345e]" : "my-1 h-px bg-[#e2e8f0]";
  const labelClass = isEnamel
    ? "flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.04em] text-[#94a3b8] uppercase"
    : "flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase";

  return (
    <>
      {groups.map((group, idx) => (
        <Fragment key={group.providerId}>
          {idx > 0 ? <ComboboxSeparator className={sepClass} /> : null}
          <ComboboxGroup>
            <ComboboxGroupLabel className={labelClass}>
              <span className="truncate">{group.providerName}</span>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal ${badgeClassesForTone(group.badge.tone, surface)}`}
              >
                {group.badge.label}
              </span>
            </ComboboxGroupLabel>
            {group.models.map((model) => (
              <ModelComboboxOption
                key={encodeModelKey(model.provider, model.id)}
                model={model}
                providerName={group.providerName}
                surface={surface}
              />
            ))}
          </ComboboxGroup>
        </Fragment>
      ))}
    </>
  );
}

export function PickerStatusFeedback({
  shouldPersist,
  errorMessage,
  statusMessage,
  surface,
}: {
  readonly shouldPersist: boolean;
  readonly errorMessage: string | null;
  readonly statusMessage: string | null;
  readonly surface: "porcelain" | "enamel";
}) {
  if (!shouldPersist) {
    return null;
  }
  return (
    <>
      {errorMessage === null ? null : (
        <output
          className={
            surface === "enamel"
              ? "block text-[12px] font-semibold text-[#fcc2c7]"
              : "block text-[12px] font-semibold text-[#b31623]"
          }
          role="alert"
        >
          {errorMessage}
        </output>
      )}
      {statusMessage === null ? null : (
        <output
          className={
            surface === "enamel"
              ? "block text-[12px] font-semibold text-[#86efac]"
              : "block text-[12px] font-semibold text-[#125c28]"
          }
        >
          {statusMessage}
        </output>
      )}
    </>
  );
}

export interface ModelComboboxControlProps {
  readonly label: string;
  readonly selectedKey: string | null;
  readonly groups: readonly GroupedProviderModels[];
  readonly disabled: boolean;
  readonly surface: "porcelain" | "enamel";
  readonly itemToLabel: (key: string) => string;
  readonly onValueChange: (next: string | null) => void;
}

export function ModelComboboxControl(p: ModelComboboxControlProps) {
  const isEnamel = p.surface === "enamel";
  const labelClass = isEnamel
    ? "block text-[12px] font-semibold tracking-[0.03em] text-[#dbe4f5]"
    : FIELD_LABEL_PORCELAIN;
  const comboboxItems = useMemo(
    () =>
      p.groups.flatMap((g) =>
        g.models.map((m) => ({ value: encodeModelKey(m.provider, m.id), label: m.name })),
      ),
    [p.groups],
  );
  return (
    <Combobox
      autoHighlight
      disabled={p.disabled}
      items={comboboxItems}
      itemToLabel={p.itemToLabel}
      onValueChange={p.onValueChange}
      presentation="auto"
      value={p.selectedKey}
    >
      <div className="space-y-1.5">
        <ComboboxLabel className={labelClass}>{p.label}</ComboboxLabel>
        <div className="flex items-stretch gap-1.5">
          <ComboboxInput
            className={isEnamel ? ENAMEL_INPUT : PORCELAIN_INPUT}
            placeholder="Search configured models…"
          />
          <ComboboxTrigger
            aria-label={`Show ${p.label.toLowerCase()} options`}
            className={isEnamel ? TRIGGER_ENAMEL : TRIGGER_PORCELAIN}
          >
            <ChevronDownIcon className="h-4 w-4" />
          </ComboboxTrigger>
        </div>
      </div>
      <ComboboxContent className={isEnamel ? POPUP_ENAMEL : POPUP_PORCELAIN} sideOffset={6}>
        <ComboboxEmpty className="px-3 py-5 text-center text-[13px] text-[#64748b]">
          No matching configured models.
        </ComboboxEmpty>
        <ComboboxList className="max-h-[300px] overflow-y-auto p-1.5">
          <ModelComboboxGroups groups={p.groups} surface={p.surface} />
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
