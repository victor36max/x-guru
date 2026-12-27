import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import type { SyntheticEvent } from "react";
import { formatLastSyncTimestamp } from "../../components/onboarding-gate-helpers";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SWITCH_THUMB,
  SWITCH_TRACK,
} from "../../components/ui";
import { type XApiStatusDto, formatHandle } from "../../lib";
export { XApiCredentialsForm, type XApiCredentialsFormProps } from "./settings-xapi-credentials";

function XApiStatsRow(p: {
  readonly xapiStatus: XApiStatusDto | undefined;
  readonly defaultBudget: number;
  readonly cachePending: boolean;
  readonly onClearCache: () => void;
}) {
  const calls = String(p.xapiStatus?.usageToday.totalCalls ?? 0);
  const hits = String(p.xapiStatus?.usageToday.cacheHits ?? 0);
  const rem = String(p.xapiStatus?.remainingBudget ?? p.defaultBudget);
  const budget = String(p.xapiStatus?.dailyCreditBudget ?? p.defaultBudget);
  const fresh = String(p.xapiStatus?.cacheStats.freshEntries ?? 0);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Calls Today
        </p>
        <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">{calls}</p>
        <p className="tnum text-[12px] text-[#475569]">{hits} cache hits</p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Remaining Budget
        </p>
        <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">{rem}</p>
        <p className="tnum text-[12px] text-[#475569]">of {budget} daily units</p>
      </div>
      <div className="flex flex-col justify-between rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
            SQLite Response Cache
          </p>
          <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">{fresh} fresh</p>
        </div>
        <Button
          className={`${BTN_PORCELAIN_SECONDARY} mt-2`}
          disabled={p.cachePending}
          onClick={p.onClearCache}
        >
          {p.cachePending ? "Clearing…" : "Clear Cache"}
        </Button>
      </div>
    </div>
  );
}

export interface XApiBudgetCardProps {
  readonly handle: string;
  readonly xApiConfigured: boolean;
  readonly xApiEnabled: boolean;
  readonly lastXSyncAt: string | null;
  readonly xapiStatus: XApiStatusDto | undefined;
  readonly dailyBudget: string;
  readonly defaultBudget: number;
  readonly togglePending: boolean;
  readonly budgetPending: boolean;
  readonly cachePending: boolean;
  readonly syncPending: boolean;
  readonly onToggle: (checked: boolean) => void;
  readonly onSyncNow: () => void;
  readonly onBudgetChange: (v: string) => void;
  readonly onBudgetSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
  readonly onClearCache: () => void;
}

function getConnectionBadge(xApiConfigured: boolean, xApiEnabled: boolean) {
  if (xApiConfigured) {
    return xApiEnabled
      ? { label: "Connected · Read-Only", cls: "border-[#22b14c] bg-[#f0fdf4] text-[#125c28]" }
      : { label: "Paused (Local Mode)", cls: "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]" };
  }
  return { label: "Credentials Missing", cls: "border-[#b45309] bg-[#fffbeb] text-[#92400e]" };
}

function XApiConnectionRow(p: {
  readonly handle: string;
  readonly xApiConfigured: boolean;
  readonly xApiEnabled: boolean;
  readonly lastXSyncAt: string | null;
  readonly syncPending: boolean;
  readonly onSyncNow: () => void;
}) {
  const badge = getConnectionBadge(p.xApiConfigured, p.xApiEnabled);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4"
      data-testid="settings-xapi-connection-row"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
            data-testid="settings-xapi-status-badge"
          >
            {badge.label}
          </span>
          <span className="tnum text-[12px] font-semibold text-[#0f172a]">
            {formatHandle(p.handle)}
          </span>
        </div>
        <p className="tnum text-[12px] text-[#475569]">
          Last synced:{" "}
          <span className="font-semibold text-[#0f172a]">
            {formatLastSyncTimestamp(p.lastXSyncAt)}
          </span>
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="settings-sync-x-now-btn"
        disabled={p.syncPending}
        onClick={p.onSyncNow}
      >
        {p.syncPending ? "Syncing X…" : "Sync X Now"}
      </Button>
    </div>
  );
}

function XApiToggleRow(p: {
  readonly xApiEnabled: boolean;
  readonly togglePending: boolean;
  readonly onToggle: (checked: boolean) => void;
}) {
  return (
    <Field className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="space-y-0.5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>X API Manual Sync Master Toggle</FieldLabel>
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          {p.xApiEnabled
            ? "ON — Manual Sync enabled (read-only by default, zero background polling)."
            : "PAUSED — Local Mode active (deterministic linters & charts stay offline)."}
        </FieldDescription>
      </div>
      <Switch
        checked={p.xApiEnabled}
        className={SWITCH_TRACK}
        disabled={p.togglePending}
        onCheckedChange={p.onToggle}
      >
        <SwitchThumb className={SWITCH_THUMB} />
      </Switch>
    </Field>
  );
}

function XApiBudgetForm(p: {
  readonly dailyBudget: string;
  readonly budgetPending: boolean;
  readonly onBudgetChange: (v: string) => void;
  readonly onBudgetSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="flex flex-wrap items-end gap-3" noValidate onSubmit={p.onBudgetSubmit}>
      <Field className="w-full max-w-[240px] space-y-1.5" name="dailyCreditBudget">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Daily Credit Budget (Units)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onBudgetChange}
          type="number"
          value={p.dailyBudget}
        />
      </Field>
      <Button className={BTN_PRIMARY} disabled={p.budgetPending} type="submit">
        {p.budgetPending ? "Updating…" : "Update Budget"}
      </Button>
    </form>
  );
}

export function XApiBudgetCard(p: XApiBudgetCardProps) {
  return (
    <section className={PORCELAIN_CARD} data-testid="settings-xapi-card">
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Connected X API (Mandatory, Read-Only, Credit-Safe)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Enabled by default for live profile sync, stage diagnosis, and Ask Agent read-only tools —
          zero background polling, SQLite-cached, and daily budget capped.
        </p>
      </div>
      <div className="space-y-5 p-5">
        <XApiConnectionRow
          handle={p.handle}
          lastXSyncAt={p.lastXSyncAt}
          onSyncNow={p.onSyncNow}
          syncPending={p.syncPending}
          xApiConfigured={p.xApiConfigured}
          xApiEnabled={p.xApiEnabled}
        />
        <XApiToggleRow
          onToggle={p.onToggle}
          togglePending={p.togglePending}
          xApiEnabled={p.xApiEnabled}
        />
        <XApiStatsRow
          cachePending={p.cachePending}
          defaultBudget={p.defaultBudget}
          onClearCache={p.onClearCache}
          xapiStatus={p.xapiStatus}
        />
        <XApiBudgetForm
          budgetPending={p.budgetPending}
          dailyBudget={p.dailyBudget}
          onBudgetChange={p.onBudgetChange}
          onBudgetSubmit={p.onBudgetSubmit}
        />
      </div>
    </section>
  );
}
