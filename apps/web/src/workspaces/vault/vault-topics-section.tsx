import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TOPIC_PILLAR_FALLBACK_PROMPTS,
  type TopicPillarCategory,
  validateTopicPillars,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type SetTopicInputDto,
  type TopicPillarDto,
  buildDiscoverTopicsAgentPrompt,
  queryKeys,
  saveTopicPillars,
  useAskAgent,
} from "../../lib";

interface PillarDraft {
  readonly slot: 1 | 2 | 3;
  readonly label: string;
  readonly category: TopicPillarCategory;
}

const SLOT_NUMBERS = [1, 2, 3] as const;

const CATEGORY_OPTIONS: { value: TopicPillarCategory; label: string }[] = [
  { value: "money", label: "Money (what you do for a living)" },
  { value: "love", label: "Love (what you care deeply about)" },
  { value: "arguing", label: "Can't stop arguing about" },
  { value: "custom", label: "Custom pillar" },
];

const DEFAULT_FALLBACK_LABELS: readonly PillarDraft[] = [
  { slot: 1, label: "Shipping local-first developer tools", category: "money" },
  { slot: 2, label: "Small-account craft & writing clarity", category: "love" },
  { slot: 3, label: "Why AI slop kills real human audiences", category: "arguing" },
];

function buildInitialSlots(topics: readonly TopicPillarDto[]): readonly PillarDraft[] {
  const bySlot = new Map(topics.map((t) => [t.slot, t]));
  return SLOT_NUMBERS.map((slot) => {
    const existing = bySlot.get(slot);
    if (existing !== undefined) {
      return { slot, label: existing.label, category: existing.category };
    }
    const category: TopicPillarCategory = slot === 1 ? "money" : slot === 2 ? "love" : "arguing";
    return { slot, label: "", category };
  });
}

function PillarSlotRow({
  draft,
  promptHint,
  onLabelChange,
  onCategoryChange,
}: {
  readonly draft: PillarDraft;
  readonly promptHint: string;
  readonly onLabelChange: (slot: 1 | 2 | 3, label: string) => void;
  readonly onCategoryChange: (slot: 1 | 2 | 3, category: TopicPillarCategory) => void;
}) {
  const handleLabel = useCallback(
    (value: string) => {
      onLabelChange(draft.slot, value);
    },
    [draft.slot, onLabelChange],
  );
  const handleCategory = useCallback(
    (value: string | null) => {
      if (value === "money" || value === "love" || value === "arguing" || value === "custom") {
        onCategoryChange(draft.slot, value);
      }
    },
    [draft.slot, onCategoryChange],
  );
  return (
    <div className="grid grid-cols-1 gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Field className="space-y-1.5" name={`pillarLabel-${String(draft.slot)}`}>
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Pillar Slot {String(draft.slot)}</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={handleLabel}
          placeholder={promptHint}
          value={draft.label}
        />
      </Field>
      <SelectField
        items={CATEGORY_OPTIONS}
        label={`Slot ${String(draft.slot)} Category`}
        onValueChange={handleCategory}
        value={draft.category}
      />
    </div>
  );
}

function useTopicSaveMutation(onSaved: (count: number) => void, onErr: (msg: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: readonly SetTopicInputDto[]) => saveTopicPillars(payload),
    onSuccess: (res) => {
      onSaved(res.topics.length);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.matrix });
    },
    onError: (err) => {
      onErr(err instanceof Error ? err.message : "Could not save topic pillars.");
    },
  });
}

function useSlotState(topics: readonly TopicPillarDto[], onClearSaved: () => void) {
  const [slots, setSlots] = useState<readonly PillarDraft[]>(() => buildInitialSlots(topics));
  const onLabelChange = useCallback(
    (slot: 1 | 2 | 3, label: string) => {
      onClearSaved();
      setSlots((prev) => prev.map((item) => (item.slot === slot ? { ...item, label } : item)));
    },
    [onClearSaved],
  );
  const onCategoryChange = useCallback(
    (slot: 1 | 2 | 3, category: TopicPillarCategory) => {
      onClearSaved();
      setSlots((prev) => prev.map((item) => (item.slot === slot ? { ...item, category } : item)));
    },
    [onClearSaved],
  );
  const resetToFallback = useCallback(() => {
    setSlots(DEFAULT_FALLBACK_LABELS);
  }, []);
  return { slots, onLabelChange, onCategoryChange, resetToFallback };
}

function toPillarPayload(drafts: readonly PillarDraft[]): readonly SetTopicInputDto[] {
  return drafts.map((item, idx) => ({
    slot: SLOT_NUMBERS[idx] ?? 1,
    label: item.label.trim(),
    category: item.category,
  }));
}

function useTopicPillarsForm(topics: readonly TopicPillarDto[]) {
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearSaved = useCallback(() => {
    setSavedMessage(null);
  }, []);
  const s = useSlotState(topics, clearSaved);
  const activeDrafts = useMemo(
    () => s.slots.filter((item) => item.label.trim().length > 0),
    [s.slots],
  );
  const validation = useMemo(
    () =>
      validateTopicPillars(
        activeDrafts.map((item) => ({ label: item.label.trim(), category: item.category })),
      ),
    [activeDrafts],
  );
  const onSaved = useCallback((count: number) => {
    setSavedMessage(`Locked ${String(count)} active topic pillar(s).`);
    setErrorMessage(null);
  }, []);
  const saveMutation = useTopicSaveMutation(onSaved, setErrorMessage);
  const onApplyFallbackTemplate = useCallback(() => {
    setSavedMessage(null);
    setErrorMessage(null);
    s.resetToFallback();
  }, [s]);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!validation.valid) {
        setErrorMessage(validation.errors[0] ?? "Fix topic pillar validation errors first.");
        return;
      }
      saveMutation.mutate(toPillarPayload(activeDrafts));
    },
    [activeDrafts, saveMutation, validation],
  );
  return {
    ...s,
    validation,
    savedMessage,
    errorMessage,
    isPending: saveMutation.isPending,
    onApplyFallbackTemplate,
    onSubmit,
  };
}

function TopicValidationMessages({
  warnings,
  errors,
}: {
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
}) {
  return (
    <>
      {warnings.length === 0 ? null : (
        <ul className="space-y-1 rounded-[6px] border border-[#ffc20e] bg-[#fffbeb] p-3 text-[12px] font-medium text-[#b45309]">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {errors.length === 0 ? null : (
        <ul className="space-y-1 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3 text-[12px] font-medium text-[#b31623]">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function TopicsHeaderBar(p: { readonly onDiscover: () => void; readonly onFallback: () => void }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cbd5e1] pb-4">
      <div className="max-w-[68ch]">
        <h2 className="text-[15px] font-bold text-[#0f172a]">Strict 3-Topic Pillar Lock (Ch 6)</h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">Exactly 3 slots—never 1, never 9.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={BTN_PRIMARY}
          data-testid="vault-topics-ask-agent-btn"
          onClick={p.onDiscover}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Discover My 3 Topics with Agent</span>
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onFallback}>
          Fill Money / Love / Arguing Helper
        </Button>
      </div>
    </div>
  );
}

export function VaultTopicsSection({ topics }: { readonly topics: readonly TopicPillarDto[] }) {
  const { askAgent } = useAskAgent();
  const f = useTopicPillarsForm(topics);
  const handleDiscover = useCallback(() => {
    askAgent(buildDiscoverTopicsAgentPrompt(topics.map((t) => `${t.category}:${t.label}`)));
  }, [askAgent, topics]);
  const idleMsg = f.validation.isOptimalThree
    ? "Optimal 3/3 pillars locked."
    : `${String(f.validation.count)} / 3 slots filled.`;
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <TopicsHeaderBar onDiscover={handleDiscover} onFallback={f.onApplyFallbackTemplate} />
      <form className="mt-4 space-y-3" onSubmit={f.onSubmit}>
        {f.slots.map((draft, idx) => (
          <PillarSlotRow
            key={draft.slot}
            draft={draft}
            onCategoryChange={f.onCategoryChange}
            onLabelChange={f.onLabelChange}
            promptHint={TOPIC_PILLAR_FALLBACK_PROMPTS[idx]?.prompt ?? "Specific topic pillar"}
          />
        ))}
        <TopicValidationMessages errors={f.validation.errors} warnings={f.validation.warnings} />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <FormStatusLine
            errorMessage={f.errorMessage}
            idleMessage={idleMsg}
            savedMessage={f.savedMessage}
          />
          <Button
            className={BTN_PRIMARY}
            disabled={f.isPending || !f.validation.valid}
            type="submit"
          >
            {f.isPending ? "Locking…" : "Lock Topic Pillars"}
          </Button>
        </div>
      </form>
    </section>
  );
}
