import {
  NINETEEN_STEP_CHECKLIST,
  type NineteenStepChecklistItem,
  type PlanTier,
  evaluateNineteenStepChecklist,
} from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useMemo, useState } from "react";
import { CheckboxField, PORCELAIN_CARD, ProgressBarField } from "../../components/ui";
import { RateCeilingMonitorCard } from "./lab-rate-ceiling-card";

const CHECKLIST_STORAGE_KEY = "xguru.19step.completed.v1";

function loadStoredSteps(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is number => typeof v === "number" && Number.isInteger(v))
      : [];
  } catch {
    return [];
  }
}

function persistSteps(steps: readonly number[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(steps));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

function ChecklistStepRow({
  item,
  checked,
  onToggle,
}: {
  readonly item: NineteenStepChecklistItem;
  readonly checked: boolean;
  readonly onToggle: (step: number, next: boolean) => void;
}) {
  const handleChange = useCallback(
    (state: CheckedState) => {
      onToggle(item.step, state === true);
    },
    [item.step, onToggle],
  );
  return (
    <CheckboxField
      checked={checked}
      description={`Category: ${item.category}`}
      label={`${String(item.step)}. ${item.title}`}
      onCheckedChange={handleChange}
    />
  );
}

function NineteenStepChecklistCard() {
  const [completedSteps, setCompletedSteps] = useState<number[]>(loadStoredSteps);
  const progress = useMemo(() => evaluateNineteenStepChecklist(completedSteps), [completedSteps]);
  const onToggleStep = useCallback((step: number, next: boolean) => {
    setCompletedSteps((prev) => {
      const updated = next
        ? prev.includes(step)
          ? prev
          : [...prev, step]
        : prev.filter((s) => s !== step);
      persistSteps(updated);
      return updated;
    });
  }, []);
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          19-Step Condensed X Growth Checklist (Ch 26)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          {progress.nextItem === undefined
            ? "All 19 foundational steps checked."
            : `Next: #${String(progress.nextItem.step)} — ${progress.nextItem.title}`}
        </p>
      </div>
      <ProgressBarField
        label="19-Step Checklist Completion"
        max={19}
        tone={progress.completedCount === 19 ? "green" : "cobalt"}
        value={progress.completedCount}
        valueText={`${String(progress.completedCount)} / 19 (${String(Math.round(progress.completionPercent))}%)`}
      />
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {NINETEEN_STEP_CHECKLIST.map((item) => (
          <ChecklistStepRow
            key={item.step}
            checked={completedSteps.includes(item.step)}
            item={item}
            onToggle={onToggleStep}
          />
        ))}
      </div>
    </section>
  );
}

export function LabChecklistAndRatesSection({
  planTier,
  repliesToday,
  baselineMedianViews,
}: {
  readonly planTier: PlanTier;
  readonly repliesToday: number;
  readonly baselineMedianViews: number;
}) {
  return (
    <div className="space-y-5">
      <RateCeilingMonitorCard
        baselineMedianViews={baselineMedianViews}
        planTier={planTier}
        repliesToday={repliesToday}
      />
      <NineteenStepChecklistCard />
    </div>
  );
}
