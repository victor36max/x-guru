import {
  type PayoutPeriodInput,
  type PayoutPeriodMetrics,
  QUALIFIED_IMPRESSION_MIN_VIEWPORT_PERCENT,
  calculatePayoutVolatility,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";

const PAYOUT_PERIODS_STORAGE_KEY = "xguru.payoutPeriods.v1";

function isValidPayoutPeriod(item: unknown): item is PayoutPeriodInput {
  if (typeof item !== "object" || item === null) return false;
  return (
    "periodLabel" in item &&
    "payoutUsd" in item &&
    "impressions" in item &&
    typeof item.periodLabel === "string" &&
    typeof item.payoutUsd === "number" &&
    typeof item.impressions === "number"
  );
}

function loadStoredPayoutPeriods(): readonly PayoutPeriodInput[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PAYOUT_PERIODS_STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry) => isValidPayoutPeriod(entry)) : [];
  } catch {
    return [];
  }
}

function persistPayoutPeriods(periods: readonly PayoutPeriodInput[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PAYOUT_PERIODS_STORAGE_KEY, JSON.stringify(periods));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

function formatDeltaPct(delta: number | undefined): string {
  if (delta === undefined) return "Baseline";
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta.toFixed(1)}%`;
}

interface PayoutEntryFormProps {
  readonly label: string;
  readonly setLabel: (v: string) => void;
  readonly payoutStr: string;
  readonly setPayoutStr: (v: string) => void;
  readonly impStr: string;
  readonly setImpStr: (v: string) => void;
  readonly onSubmit: (e: SyntheticEvent<HTMLFormElement>) => void;
}

function PayoutEntryForm(p: PayoutEntryFormProps) {
  return (
    <form className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 sm:items-end" onSubmit={p.onSubmit}>
      <Field className="space-y-1" name="payoutPeriodLabel">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Period</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={p.setLabel} value={p.label} />
      </Field>
      <Field className="space-y-1" name="payoutAmountUsd">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Payout ($ USD)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.setPayoutStr}
          placeholder="e.g. 850"
          step="0.01"
          type="number"
          value={p.payoutStr}
        />
      </Field>
      <Field className="space-y-1" name="payoutImpressions">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Impressions</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={1}
          onValueChange={p.setImpStr}
          placeholder="e.g. 4200000"
          type="number"
          value={p.impStr}
        />
      </Field>
      <Button className={BTN_PORCELAIN_SECONDARY} type="submit">
        Log Payout Period
      </Button>
    </form>
  );
}

function PayoutPeriodRow({
  item,
  index,
  onRemove,
}: {
  readonly item: PayoutPeriodMetrics;
  readonly index: number;
  readonly onRemove: (index: number) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);
  const payoutText = `$${item.payoutUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const impText = item.impressions.toLocaleString("en-US");
  return (
    <tr className={item.divergentDropDetected ? "bg-[#fffbeb]" : "bg-white"}>
      <td className="px-2.5 py-2 font-semibold text-[#0f172a]">
        {item.periodLabel}
        {item.divergentDropDetected ? (
          <span className="ml-1.5 rounded-full border border-[#ffc20e] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#b45309]">
            Divergent
          </span>
        ) : null}
      </td>
      <td className="tnum px-2.5 py-2 text-[#0f172a]">
        {payoutText} ({formatDeltaPct(item.payoutChangePercent)})
      </td>
      <td className="tnum px-2.5 py-2 text-[#0f172a]">
        {impText} ({formatDeltaPct(item.impressionsChangePercent)})
      </td>
      <td className="tnum px-2.5 py-2 font-semibold text-[#1548cc]">
        ${item.payoutPer1MImpressions.toFixed(0)} / 1M (
        {formatDeltaPct(item.ratePer1MChangePercent)})
      </td>
      <td className="px-2.5 py-2 text-right">
        <Button
          aria-label={`Remove payout ${item.periodLabel}`}
          className={BTN_PORCELAIN_SECONDARY}
          onClick={handleRemove}
        >
          Remove
        </Button>
      </td>
    </tr>
  );
}

function LoggedPayoutPeriodsTable({
  periods,
  onRemove,
}: {
  readonly periods: readonly PayoutPeriodMetrics[];
  readonly onRemove: (index: number) => void;
}) {
  if (periods.length === 0) {
    return (
      <p
        className="rounded-[4px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5 text-[12px] text-[#475569]"
        data-testid="payout-periods-empty"
      >
        No payout periods logged yet. Log 2+ periods to track your blended $/1M rate and
        divergent-drop volatility.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-[6px] border border-[#cbd5e1]">
      <table
        className="w-full min-w-[540px] border-collapse text-left text-[12px]"
        data-testid="payout-periods-list"
      >
        <thead>
          <tr className="border-b border-[#cbd5e1] bg-[#f1f5f9] text-[#0f172a]">
            <th className="px-2.5 py-1.5 font-bold">Period</th>
            <th className="px-2.5 py-1.5 font-bold">Payout (Δ%)</th>
            <th className="px-2.5 py-1.5 font-bold">Impressions (Δ%)</th>
            <th className="px-2.5 py-1.5 font-bold">Rate / 1M (Δ%)</th>
            <th className="px-2.5 py-1.5 text-right font-bold">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">
          {periods.map((item, index) => (
            <PayoutPeriodRow
              key={`${item.periodLabel}-${String(index)}`}
              index={index}
              item={item}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function usePayoutPeriodsState() {
  const [periods, setPeriods] = useState<readonly PayoutPeriodInput[]>(loadStoredPayoutPeriods);
  const [label, setLabel] = useState(
    () => `Period ${String(loadStoredPayoutPeriods().length + 1)}`,
  );
  const [payoutStr, setPayoutStr] = useState("");
  const [impStr, setImpStr] = useState("");
  const volatility = useMemo(() => calculatePayoutVolatility(periods), [periods]);
  const onAddPeriod = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const usd = Number(payoutStr);
      const imp = Number(impStr);
      if (label.trim().length === 0 || Number.isNaN(usd) || Number.isNaN(imp) || imp <= 0) return;
      setPeriods((prev) => {
        const next = [...prev, { periodLabel: label.trim(), payoutUsd: usd, impressions: imp }];
        persistPayoutPeriods(next);
        setLabel(`Period ${String(next.length + 1)}`);
        return next;
      });
      setPayoutStr("");
      setImpStr("");
    },
    [impStr, label, payoutStr],
  );
  const onRemovePeriod = useCallback((removeIndex: number) => {
    setPeriods((prev) => {
      const next = prev.filter((_, idx) => idx !== removeIndex);
      persistPayoutPeriods(next);
      return next;
    });
  }, []);
  return {
    label,
    setLabel,
    payoutStr,
    setPayoutStr,
    impStr,
    setImpStr,
    volatility,
    onAddPeriod,
    onRemovePeriod,
  };
}

export function QualifiedVolatilityPanel() {
  const s = usePayoutPeriodsState();
  const hasPeriods = s.volatility.periods.length > 0;
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[#0f172a]">
            Qualified-Impression Volatility (Ch 17)
          </h3>
          <p className="mt-0.5 text-[12px] text-[#475569]">
            Requires &gt;={String(QUALIFIED_IMPRESSION_MIN_VIEWPORT_PERCENT)}% viewport, Home
            Timeline, Premium viewers, original posts only. Benchmark note: X ad-pool payouts can
            drop ~21% even while impressions grow +17%.
          </p>
        </div>
        <span
          className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[12px] font-bold text-[#0f172a]"
          data-testid="payout-blended-rate"
        >
          {hasPeriods
            ? `Blended: $${s.volatility.blendedPayoutPer1M.toFixed(0)} / 1M`
            : "No payouts logged"}
        </span>
      </div>
      {s.volatility.hasDivergentDrop ? (
        <p className="rounded-[4px] border border-[#ffc20e] bg-[#fffbeb] px-3 py-2 text-[12px] font-semibold text-[#b45309]">
          Divergent drop detected: impressions grew while payout dropped—normal X ad-pool
          volatility.
        </p>
      ) : null}
      <LoggedPayoutPeriodsTable onRemove={s.onRemovePeriod} periods={s.volatility.periods} />
      <PayoutEntryForm
        impStr={s.impStr}
        label={s.label}
        onSubmit={s.onAddPeriod}
        payoutStr={s.payoutStr}
        setImpStr={s.setImpStr}
        setLabel={s.setLabel}
        setPayoutStr={s.setPayoutStr}
      />
    </div>
  );
}
