import {
  SHADOWBAN_AUDIT_STEPS,
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  X_UNDER_THE_HOOD_URL,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FormStatusLine,
  PORCELAIN_CARD,
} from "../../components/ui";
import type { useLabHealthController } from "./lab-health-hooks";

function TriggerCheckboxRow({
  id,
  label,
  detail,
  checked,
  onToggle,
}: {
  readonly id: ShadowbanTriggerId;
  readonly label: string;
  readonly detail: string;
  readonly checked: boolean;
  readonly onToggle: (id: ShadowbanTriggerId, active: boolean) => void;
}) {
  const handleChange = useCallback(
    (state: CheckedState) => {
      onToggle(id, state === true);
    },
    [id, onToggle],
  );
  return (
    <CheckboxField
      checked={checked}
      description={detail}
      label={label}
      onCheckedChange={handleChange}
    />
  );
}

function ShadowbanHeader({
  status,
}: {
  readonly status: "clear" | "suspected" | "confirmed_limit";
}) {
  const pillClass =
    status === "clear"
      ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-3 py-1 text-[12px] font-bold text-[#125c28]"
      : status === "suspected"
        ? "rounded-full border border-[#ffc20e] bg-[#fffbeb] px-3 py-1 text-[12px] font-bold text-[#b45309]"
        : "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-3 py-1 text-[12px] font-bold text-[#b31623]";
  const label =
    status === "clear"
      ? "Clear"
      : status === "suspected"
        ? "Suspected Limit"
        : "Confirmed Visibility Limit";
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#cbd5e1] pb-3.5">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          6-Step Manual Shadowban Self-Audit (Ch 26)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Verify visibility directly from your account + a non-follower account.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          className={BTN_PORCELAIN_SECONDARY}
          data-testid="shadowban-under-the-hood-link"
          href={X_UNDER_THE_HOOD_URL}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open X &ldquo;Under the Hood&rdquo;
        </a>
        <span className={pillClass} data-testid="shadowban-status-badge">
          {label}
        </span>
      </div>
    </div>
  );
}

function ShadowbanStepsGrid({ c }: { readonly c: ReturnType<typeof useLabHealthController> }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <CheckboxField
        checked={c.sb.postLabelsClean}
        description={SHADOWBAN_AUDIT_STEPS[0]?.instruction}
        label="Step 1 · Post labels (clean)"
        onCheckedChange={c.sb.onPostLabelsToggle}
      />
      <CheckboxField
        checked={c.sb.loginNoticesClean}
        description={SHADOWBAN_AUDIT_STEPS[1]?.instruction}
        label="Step 2 · Login notices (clean)"
        onCheckedChange={c.sb.onLoginNoticesToggle}
      />
      <CheckboxField
        checked={c.sb.searchLatestVisible}
        description={SHADOWBAN_AUDIT_STEPS[2]?.instruction}
        label="Step 3 · Search test (visible)"
        onCheckedChange={c.sb.onSearchToggle}
      />
      <CheckboxField
        checked={c.sb.suggestionVisible}
        description={SHADOWBAN_AUDIT_STEPS[3]?.instruction}
        label="Step 4 · Suggestion test (visible)"
        onCheckedChange={c.sb.onSuggestionToggle}
      />
      <CheckboxField
        checked={c.sb.replyVisibilityOk}
        description={SHADOWBAN_AUDIT_STEPS[4]?.instruction}
        label="Step 5 · Reply visibility (normal)"
        onCheckedChange={c.sb.onReplyVisToggle}
      />
      <CheckboxField
        checked={c.sb.nonFollowerImpressionsHealthy}
        description={SHADOWBAN_AUDIT_STEPS[5]?.instruction}
        label="Step 6 · Analytics split (healthy)"
        onCheckedChange={c.sb.onAnalyticsSplitToggle}
      />
    </div>
  );
}

function ShadowbanTriggersAndRecovery({
  c,
}: {
  readonly c: ReturnType<typeof useLabHealthController>;
}) {
  return (
    <>
      <CheckboxField
        checked={c.sb.verificationOffered}
        description="Toggle if X offered phone/email verification at login."
        label="Phone/email verification offered at login"
        onCheckedChange={c.sb.onVerifyOfferedToggle}
      />
      {c.liveShadowban.criticalVerificationWarning === undefined ? null : (
        <div
          className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3.5 text-[13px] font-bold text-[#b31623]"
          data-testid="shadowban-critical-warning"
          role="alert"
        >
          {c.liveShadowban.criticalVerificationWarning}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {SHADOWBAN_TRIGGERS.map((trigger) => (
          <TriggerCheckboxRow
            key={trigger.id}
            checked={c.sb.activeTriggers.includes(trigger.id)}
            detail={trigger.detail}
            id={trigger.id}
            label={trigger.label}
            onToggle={c.sb.onToggleTrigger}
          />
        ))}
      </div>
      {c.liveShadowban.recoveryChecklist.length === 0 ? null : (
        <div className="rounded-[6px] border border-[#ffc20e] bg-[#fffbeb] p-3.5 text-[12px] text-[#0f172a]">
          <p className="font-bold text-[#b45309]">Recovery Protocol</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {c.liveShadowban.recoveryChecklist.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function ShadowbanAuditCard({
  c,
}: {
  readonly c: ReturnType<typeof useLabHealthController>;
}) {
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <ShadowbanHeader status={c.liveShadowban.status} />
      <ShadowbanStepsGrid c={c} />
      <ShadowbanTriggersAndRecovery c={c} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] pt-4">
        <FormStatusLine
          errorMessage={c.errorMsg}
          idleMessage="Saves 5-Number Health + 6-Step Shadowban audit to local SQLite."
          savedMessage={c.savedMsg}
        />
        <Button className={BTN_PRIMARY} disabled={c.isPending} type="submit">
          {c.isPending ? "Saving Audit…" : "Save Health & Shadowban Audit"}
        </Button>
      </div>
    </section>
  );
}
