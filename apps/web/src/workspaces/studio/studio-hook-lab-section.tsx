import { FIVE_LINE_HOOK_SLOTS, type HookArchetypeId, evaluateFiveLineHooks } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckIcon,
  CheckboxField,
  FIELD_DESC_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../components/ui";
import { ArchetypeFrameBuilder } from "./studio-hook-archetypes";
import { FoldAndChecksColumn } from "./studio-hook-checks";
import { EMPTY_HOOK_SLOTS, type HookSlotDraft, extractFirstTwoLines } from "./studio-state";

const FALLBACK_SLOT: HookSlotDraft = { slot: 1, text: "", archetype: null, selected: false };

function stageBadgeClass(stage: "cliche" | "too_clever" | "voice"): string {
  if (stage === "voice") {
    return "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[11px] font-bold text-[#125c28]";
  }
  if (stage === "too_clever") {
    return "rounded-full border border-[#b45309] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold text-[#92400e]";
  }
  return "rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]";
}

interface HookSlotInputRowProps {
  readonly item: HookSlotDraft;
  readonly label: string;
  readonly guidance: string;
  readonly stage: "cliche" | "too_clever" | "voice";
  readonly canPromote: boolean;
  readonly onChangeText: (slot: 1 | 2 | 3 | 4 | 5, text: string) => void;
  readonly onPickSlot: (slot: 1 | 2 | 3 | 4 | 5) => void;
}

function HookSlotInputRow(p: HookSlotInputRowProps) {
  const onValueChange = useCallback(
    (val: string) => {
      p.onChangeText(p.item.slot, val);
    },
    [p],
  );
  const onSelect = useCallback(() => {
    p.onPickSlot(p.item.slot);
  }, [p]);
  const stageText =
    p.stage === "voice" ? "Real voice" : p.stage === "too_clever" ? "Too clever" : "Cliché";
  const boxCls = p.item.selected
    ? "rounded-[6px] border border-[#1e5bff] bg-[#eff4ff] p-3.5"
    : "rounded-[6px] border border-[#cbd5e1] bg-white p-3.5";

  return (
    <div className={boxCls}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0f172a]">{p.label}</span>
        <div className="flex items-center gap-2">
          <span className={stageBadgeClass(p.stage)}>{stageText}</span>
          <Button
            className={p.item.selected ? BTN_PRIMARY : BTN_PORCELAIN_SECONDARY}
            disabled={p.item.text.trim().length === 0 || !p.canPromote}
            onClick={onSelect}
          >
            {p.item.selected ? <CheckIcon className="h-3.5 w-3.5" /> : null}
            <span>{p.item.selected ? "Selected Line 1" : "Use as Line 1"}</span>
          </Button>
        </div>
      </div>
      <Field className="space-y-1" name={`hookSlot${String(p.item.slot)}`}>
        <FieldLabel className="sr-only">{`Hook Candidate ${String(p.item.slot)}`}</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onValueChange}
          placeholder={p.guidance}
          value={p.item.text}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>{p.guidance}</FieldDescription>
      </Field>
    </div>
  );
}

interface FiveHookDrawerHeaderProps {
  readonly complete: boolean;
  readonly filledCount: number;
  readonly savePending: boolean;
  readonly onPersistHooks: () => void;
}

function FiveHookDrawerHeader(p: FiveHookDrawerHeaderProps) {
  const badgeCls = p.complete
    ? "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[12px] font-bold text-[#125c28]"
    : "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[12px] font-bold text-[#92400e]";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">Forced 5-Line Hook Drawer (Ch 8)</h2>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          Draft all 5 first lines: #1–2 clichés, #3 too clever, #4–5 your real voice.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className={badgeCls} data-testid="hook-count-badge">
          {String(p.filledCount)} / 5 drafted
        </span>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={p.savePending || p.filledCount === 0}
          onClick={p.onPersistHooks}
        >
          {p.savePending ? "Saving…" : "Save Hooks"}
        </Button>
      </div>
    </div>
  );
}

interface FiveHookDrawerCardProps {
  readonly hooks: readonly HookSlotDraft[];
  readonly savePending: boolean;
  readonly onChangeSlotText: (slot: 1 | 2 | 3 | 4 | 5, text: string) => void;
  readonly onPromoteHookToComposer: (slot: 1 | 2 | 3 | 4 | 5) => void;
  readonly onPersistHooks: () => void;
}

function HookRuleNudgeBanner(p: {
  readonly warnings: readonly string[];
  readonly bypassRule: boolean;
  readonly onToggleBypass: (c: CheckedState) => void;
}) {
  return (
    <div className="space-y-2 rounded-[6px] border border-[#b45309] bg-[#fffbeb] px-3.5 py-2.5 text-[12px] font-medium text-[#92400e]">
      <p>
        {p.warnings.length > 0
          ? p.warnings.join(" ")
          : "Draft all 5 candidate hooks (#1–2 clichés, #3 too clever, #4–5 real voice) to unlock Line-1 promotion."}
      </p>
      <CheckboxField
        checked={p.bypassRule}
        label="Bypass Ch 8 5-hook rule and unlock early promotion (<5 drafted)"
        onCheckedChange={p.onToggleBypass}
        surface="porcelain"
      />
    </div>
  );
}

function FiveHookDrawerCard(p: FiveHookDrawerCardProps) {
  const [bypassRule, setBypassRule] = useState(false);
  const evaluation = useMemo(() => {
    const selectedSlot = p.hooks.find((h) => h.selected)?.slot;
    return evaluateFiveLineHooks(
      p.hooks.map((h) => h.text),
      selectedSlot,
    );
  }, [p.hooks]);
  const onToggleBypass = useCallback((c: CheckedState) => {
    setBypassRule(c === true);
  }, []);
  const canPromote = evaluation.complete || bypassRule;

  return (
    <section className={PORCELAIN_CARD} data-testid="five-hook-drawer">
      <FiveHookDrawerHeader
        complete={evaluation.complete}
        filledCount={evaluation.filledCount}
        onPersistHooks={p.onPersistHooks}
        savePending={p.savePending}
      />
      <div className="space-y-3 p-5">
        {evaluation.complete ? null : (
          <HookRuleNudgeBanner
            bypassRule={bypassRule}
            onToggleBypass={onToggleBypass}
            warnings={evaluation.warnings}
          />
        )}
        {FIVE_LINE_HOOK_SLOTS.map((meta, idx) => (
          <HookSlotInputRow
            key={meta.slot}
            canPromote={canPromote}
            guidance={meta.guidance}
            item={p.hooks[idx] ?? EMPTY_HOOK_SLOTS[idx] ?? FALLBACK_SLOT}
            label={meta.label}
            onChangeText={p.onChangeSlotText}
            onPickSlot={p.onPromoteHookToComposer}
            stage={meta.stage}
          />
        ))}
      </div>
    </section>
  );
}

export interface StudioHookLabSectionProps {
  readonly hooks: readonly HookSlotDraft[];
  readonly body: string;
  readonly handle: string;
  readonly savePending: boolean;
  readonly onUpdateHooks: (nextHooks: readonly HookSlotDraft[]) => void;
  readonly onPromoteHookToComposer: (slot: 1 | 2 | 3 | 4 | 5) => void;
  readonly onPersistHooks: () => void;
}

export function StudioHookLabSection(p: StudioHookLabSectionProps) {
  const { line1: composerLine1, line2 } = extractFirstTwoLines(p.body);
  const selectedHookText = p.hooks.find((h) => h.selected)?.text.trim() ?? "";
  const activeLine1 =
    selectedHookText.length > 0
      ? selectedHookText
      : (p.hooks.findLast((h) => h.text.trim().length > 0)?.text.trim() ?? composerLine1);

  const onChangeSlotText = useCallback(
    (slot: 1 | 2 | 3 | 4 | 5, text: string) => {
      p.onUpdateHooks(p.hooks.map((item) => (item.slot === slot ? { ...item, text } : item)));
    },
    [p],
  );
  const onInsertFromArchetype = useCallback(
    (text: string, archetypeId: HookArchetypeId) => {
      const targetSlot = p.hooks.find((item) => item.text.trim().length === 0)?.slot ?? 4;
      p.onUpdateHooks(
        p.hooks.map((item) =>
          item.slot === targetSlot ? { ...item, text, archetype: archetypeId } : item,
        ),
      );
    },
    [p],
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <FiveHookDrawerCard
          hooks={p.hooks}
          onChangeSlotText={onChangeSlotText}
          onPersistHooks={p.onPersistHooks}
          onPromoteHookToComposer={p.onPromoteHookToComposer}
          savePending={p.savePending}
        />
        <ArchetypeFrameBuilder onInsertHook={onInsertFromArchetype} />
      </div>
      <FoldAndChecksColumn
        activeLine1={activeLine1}
        fullBody={p.body}
        handle={p.handle}
        line2={line2}
      />
    </div>
  );
}
