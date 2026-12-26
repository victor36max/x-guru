import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import type { SyntheticEvent } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PasswordField,
  SWITCH_THUMB,
  SWITCH_TRACK,
} from "../../components/ui";
import type { CredentialsStatusDto, XApiStatusDto } from "../../lib";

interface XApiStatsProps {
  readonly xapiStatus: XApiStatusDto | undefined;
  readonly defaultBudget: number;
  readonly cachePending: boolean;
  readonly onClearCache: () => void;
}

function XApiStatsRow(p: XApiStatsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Calls Today
        </p>
        <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">
          {String(p.xapiStatus?.usageToday.totalCalls ?? 0)}
        </p>
        <p className="tnum text-[12px] text-[#475569]">
          {String(p.xapiStatus?.usageToday.cacheHits ?? 0)} cache hits
        </p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Remaining Budget
        </p>
        <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">
          {String(p.xapiStatus?.remainingBudget ?? p.defaultBudget)}
        </p>
        <p className="tnum text-[12px] text-[#475569]">
          of {String(p.xapiStatus?.dailyCreditBudget ?? p.defaultBudget)} daily units
        </p>
      </div>
      <div className="flex flex-col justify-between rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
            SQLite Response Cache
          </p>
          <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">
            {String(p.xapiStatus?.cacheStats.freshEntries ?? 0)} fresh
          </p>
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
  readonly xApiEnabled: boolean;
  readonly xapiStatus: XApiStatusDto | undefined;
  readonly dailyBudget: string;
  readonly defaultBudget: number;
  readonly togglePending: boolean;
  readonly budgetPending: boolean;
  readonly cachePending: boolean;
  readonly onToggle: (checked: boolean) => void;
  readonly onBudgetChange: (v: string) => void;
  readonly onBudgetSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
  readonly onClearCache: () => void;
}

function XApiToggleRow({
  xApiEnabled,
  togglePending,
  onToggle,
}: {
  readonly xApiEnabled: boolean;
  readonly togglePending: boolean;
  readonly onToggle: (checked: boolean) => void;
}) {
  return (
    <Field className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="space-y-0.5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>X API Manual Sync Master Toggle</FieldLabel>
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          {xApiEnabled
            ? "ON — Manual Sync enabled (zero background polling)."
            : "OFF — Local Mode active (100% offline)."}
        </FieldDescription>
      </div>
      <Switch
        checked={xApiEnabled}
        className={SWITCH_TRACK}
        disabled={togglePending}
        onCheckedChange={onToggle}
      >
        <SwitchThumb className={SWITCH_THUMB} />
      </Switch>
    </Field>
  );
}

export function XApiBudgetCard(p: XApiBudgetCardProps) {
  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          X API Master Toggle &amp; Credit Budget
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Defaults to OFF with zero background polling.
        </p>
      </div>
      <div className="space-y-5 p-5">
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
      </div>
    </section>
  );
}

function CredentialsStatusBanner({ credentials }: { readonly credentials: CredentialsStatusDto }) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px] text-[#475569]">
      <p className="font-semibold text-[#0f172a]">Local credentials status</p>
      <p className="mt-1">
        Bearer Token:{" "}
        <span className="tnum font-semibold text-[#0f172a]">
          {credentials.maskedBearerToken ?? "Not configured"}
        </span>{" "}
        · User OAuth Token:{" "}
        <span className="tnum font-semibold text-[#0f172a]">
          {credentials.maskedUserToken ?? "Not configured"}
        </span>
      </p>
    </div>
  );
}

export interface XApiCredentialsFormProps {
  readonly credentials: CredentialsStatusDto;
  readonly bearerToken: string;
  readonly oauthAccessToken: string;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly isPending: boolean;
  readonly onBearerChange: (v: string) => void;
  readonly onOauthChange: (v: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function XApiCredentialsForm(p: XApiCredentialsFormProps) {
  return (
    <form className={PORCELAIN_CARD} onSubmit={p.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">BYO X API v2 Credentials</h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Stored locally in your untracked data directory (never in git or SQLite).
        </p>
      </div>
      <div className="space-y-4 p-5">
        <CredentialsStatusBanner credentials={p.credentials} />
        <PasswordField
          description="Used for manual sync when X API is ON."
          label="X API Bearer Token (Read / Sync)"
          name="xapiBearerToken"
          onValueChange={p.onBearerChange}
          placeholder="Paste X API v2 Bearer Token…"
          toggleLabel="Show Bearer Token"
          value={p.bearerToken}
        />
        <PasswordField
          description="Only used after human confirmation at the 5-Check Publish Gate."
          label="X API OAuth User Access Token (Optional Gated Publish)"
          name="xapiUserToken"
          onValueChange={p.onOauthChange}
          placeholder="Paste OAuth 2.0 User Access Token…"
          toggleLabel="Show User Access Token"
          value={p.oauthAccessToken}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={p.errorMessage}
          idleMessage="Secrets are masked after saving (0600 mode)."
          savedMessage={p.statusMessage}
        />
        <Button className={BTN_PRIMARY} disabled={p.isPending} type="submit">
          {p.isPending ? "Saving…" : "Save X API Credentials"}
        </Button>
      </div>
    </form>
  );
}
