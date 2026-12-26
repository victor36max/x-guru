import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import {
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FormStatusLine,
  PORCELAIN_CARD,
  ProgressBarField,
} from "../../components/ui";

export { QualifiedVolatilityPanel } from "./lab-payout-volatility";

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
