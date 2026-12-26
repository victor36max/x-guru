import {
  type PayoutPeriodInput,
  QUALIFIED_IMPRESSION_MIN_VIEWPORT_PERCENT,
  calculatePayoutVolatility,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  ProgressBarField,
} from "../../components/ui";

function RunwayStatTile({
  label,
  value,
  tone = "text-white",
}: {
  readonly label: string;
  readonly value: number;
  readonly tone?: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5">
      <p className="text-[11px] font-semibold text-[#94a3b8]">{label}</p>
      <p className={`tnum mt-1 text-[20px] font-bold ${tone}`}>{String(value)}</p>
    </div>
  );
}

export function AssetRunwayCard({
  storyCount,
  publishedCount,
  regularsCount,
  questCompletedCount,
}: {
  readonly storyCount: number;
  readonly publishedCount: number;
  readonly regularsCount: number;
  readonly questCompletedCount: number;
}) {
  return (
    <section className={`${ENAMEL_CARD} space-y-4 p-5`} data-testid="ninety-day-runway-card">
      <div>
        <h2 className="text-[15px] font-bold text-white">90-Day Durable Asset Runway (Ch 24)</h2>
        <p className="mt-0.5 text-[12px] text-[#94a3b8]">
          90 days builds 100 concrete stories, real peers, and a stranger-first ear.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5">
          <ProgressBarField
            label="Story Bank Asset"
            max={100}
            surface="enamel"
            tone={storyCount >= 100 ? "green" : "cobalt"}
            value={storyCount}
            valueText={`${String(storyCount)} / 100`}
          />
        </div>
        <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5">
          <ProgressBarField
            label="30-Day Quest"
            max={30}
            surface="enamel"
            tone={questCompletedCount >= 30 ? "green" : "cobalt"}
            value={questCompletedCount}
            valueText={`${String(questCompletedCount)} / 30 days`}
          />
        </div>
        <RunwayStatTile label="Published Posts" value={publishedCount} />
        <RunwayStatTile
          label="Recurring Peers / Regulars"
          tone="text-[#7ede99]"
          value={regularsCount}
        />
      </div>
    </section>
  );
}

export interface DayZeroPaperworkProps {
  readonly identityVerified: boolean;
  readonly payoutConnected: boolean;
  readonly onIdentityToggle: (c: CheckedState) => void;
  readonly onPayoutToggle: (c: CheckedState) => void;
  readonly onSave: () => void;
  readonly isPending: boolean;
  readonly savedMsg: string | null;
  readonly errorMsg: string | null;
}

export function DayZeroPaperworkCard(p: DayZeroPaperworkProps) {
  const ready = p.identityVerified && p.payoutConnected;
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`} data-testid="day-zero-paperwork-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Always-Accessible Day-0 Paperwork Checklist (Ch 17)
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Finish identity &amp; payout setup early so breakouts never stall.
          </p>
        </div>
        <span
          className={
            ready
              ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-3 py-1 text-[12px] font-bold text-[#125c28]"
              : "rounded-full border border-[#ffc20e] bg-[#fffbeb] px-3 py-1 text-[12px] font-bold text-[#b45309]"
          }
        >
          {ready ? "Paperwork Ready" : "Action Needed"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <CheckboxField
          checked={p.identityVerified}
          description="Government ID / Creator Studio verification finished."
          label="Identity verification completed"
          onCheckedChange={p.onIdentityToggle}
        />
        <CheckboxField
          checked={p.payoutConnected}
          description="Stripe / bank payout account linked and active."
          label="Payout account connected"
          onCheckedChange={p.onPayoutToggle}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FormStatusLine
          errorMessage={p.errorMsg}
          idleMessage="Persisted inside your local SQLite health audit."
          savedMessage={p.savedMsg}
        />
        <Button className={BTN_PRIMARY} disabled={p.isPending} onClick={p.onSave}>
          {p.isPending ? "Saving…" : "Save Creator Studio Readiness"}
        </Button>
      </div>
    </section>
  );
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

function usePayoutPeriodsState() {
  const [periods, setPeriods] = useState<readonly PayoutPeriodInput[]>([
    { periodLabel: "Period 1", payoutUsd: 9013, impressions: 43_700_000 },
    { periodLabel: "Period 2", payoutUsd: 7114, impressions: 51_200_000 },
  ]);
  const [label, setLabel] = useState("Period 3");
  const [payoutStr, setPayoutStr] = useState("");
  const [impStr, setImpStr] = useState("");
  const volatility = useMemo(() => calculatePayoutVolatility(periods), [periods]);
  const onAddPeriod = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const usd = Number(payoutStr);
      const imp = Number(impStr);
      if (label.trim().length === 0 || Number.isNaN(usd) || Number.isNaN(imp) || imp <= 0) return;
      setPeriods((prev) => [
        ...prev,
        { periodLabel: label.trim(), payoutUsd: usd, impressions: imp },
      ]);
      setLabel(`Period ${String(periods.length + 2)}`);
      setPayoutStr("");
      setImpStr("");
    },
    [impStr, label, payoutStr, periods.length],
  );
  return { label, setLabel, payoutStr, setPayoutStr, impStr, setImpStr, volatility, onAddPeriod };
}

export function QualifiedVolatilityPanel() {
  const s = usePayoutPeriodsState();
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[#0f172a]">
            Qualified-Impression Volatility (Ch 17)
          </h3>
          <p className="mt-0.5 text-[12px] text-[#475569]">
            Requires &gt;={String(QUALIFIED_IMPRESSION_MIN_VIEWPORT_PERCENT)}% viewport, Home
            Timeline, Premium viewers, original posts only.
          </p>
        </div>
        <span className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[12px] font-bold text-[#0f172a]">
          Blended: ${s.volatility.blendedPayoutPer1M.toFixed(0)} / 1M
        </span>
      </div>
      {s.volatility.hasDivergentDrop ? (
        <p className="rounded-[4px] border border-[#ffc20e] bg-[#fffbeb] px-3 py-2 text-[12px] font-semibold text-[#b45309]">
          Divergent drop detected: impressions grew while payout dropped—normal X ad-pool
          volatility.
        </p>
      ) : null}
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
