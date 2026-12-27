import { PLAN_MEDIAN_BENCHMARKS, scanBioAndPinnedLinks } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo } from "react";
import { UnderTheHoodLinkBanner } from "../../components/algorithm-guardrail-cards";
import {
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type HealthHistoryResponseDto,
  buildLabDiagnoseAgentPrompt,
  formatPlanLabel,
  useAskAgent,
} from "../../lib";
import { useLabHealthController } from "./lab-health-hooks";
import { ShadowbanAuditCard } from "./lab-shadowban-card";

function HealthHistoryList({ history }: { readonly history: HealthHistoryResponseDto["history"] }) {
  if (history.length === 0) {
    return <p className="text-[12px] text-[#94a3b8]">No saved weekly audits yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[#24345e] text-[#94a3b8]">
            <th className="py-2 pr-3 font-semibold">Date</th>
            <th className="py-2 pr-3 font-semibold">Plan</th>
            <th className="py-2 pr-3 font-semibold">Median Views</th>
            <th className="py-2 pr-3 font-semibold">ER %</th>
            <th className="py-2 font-semibold">First Failing Step</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#24345e]">
          {history.slice(0, 6).map((item) => (
            <tr key={item.id}>
              <td className="tnum py-2 pr-3 text-[#dbe4f5]">
                {(item.auditDate ?? item.createdAt).slice(0, 10)}
              </td>
              <td className="py-2 pr-3 text-[#dbe4f5]">{formatPlanLabel(item.planTier)}</td>
              <td className="tnum py-2 pr-3 font-semibold text-white">
                {String(Math.round(item.medianViewsPerPost))}
              </td>
              <td className="tnum py-2 pr-3 text-[#dbe4f5]">
                {item.engagementRatePct.toFixed(2)}%
              </td>
              <td
                className={
                  item.firstFailingStep === "healthy"
                    ? "py-2 font-bold text-[#7ede99]"
                    : "py-2 font-bold text-[#fde07a]"
                }
              >
                {item.firstFailingStep}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FiveNumberNumericRow({ c }: { readonly c: ReturnType<typeof useLabHealthController> }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field className="space-y-1" name="labHealthMedian">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>2. Median Views / Post</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={c.fn.setMedianViews}
          type="number"
          value={c.fn.medianViews}
        />
      </Field>
      <Field className="space-y-1" name="labHealthEr">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>3. Engagement Rate (%)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={c.fn.setEngagementPct}
          step="0.05"
          type="number"
          value={c.fn.engagementPct}
        />
      </Field>
      <Field className="space-y-1" name="labHealthVisits">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>4. Weekly Profile Visits</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={c.fn.setProfileVisits}
          type="number"
          value={c.fn.profileVisits}
        />
      </Field>
      <Field className="space-y-1" name="labHealthFollowers">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>5. Weekly New Followers</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={c.fn.setNewFollowers}
          type="number"
          value={c.fn.newFollowers}
        />
      </Field>
    </div>
  );
}

function FiveNumberInputsGrid({ c }: { readonly c: ReturnType<typeof useLabHealthController> }) {
  return (
    <>
      <FiveNumberNumericRow c={c} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <CheckboxField
          checked={c.fn.hasLabels}
          label="1. Active X post labels or account notices present"
          onCheckedChange={c.fn.onLabelsToggle}
        />
        <CheckboxField
          checked={c.fn.nonFollowerReplies}
          label="3b. Getting replies from non-followers"
          onCheckedChange={c.fn.onNonFolToggle}
        />
        <CheckboxField
          checked={c.fn.visitsGrowing}
          label="4b. Profile visits growing week-over-week"
          onCheckedChange={c.fn.onVisitsGrowToggle}
        />
        <CheckboxField
          checked={c.fn.followersRising}
          label="5b. New followers rising weekly"
          onCheckedChange={c.fn.onFolRiseToggle}
        />
      </div>
    </>
  );
}

function FiveNumberStepsList({ c }: { readonly c: ReturnType<typeof useLabHealthController> }) {
  return (
    <ol className="space-y-1.5 rounded-[6px] border border-[#24345e] bg-[#0b1230] p-4 text-[12px] text-[#f8fafc]">
      {c.liveHealth.steps.map((step) => (
        <li
          key={step.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-3 py-2"
        >
          <div>
            <span className="font-bold text-white">
              {String(step.order)}. {step.label}
            </span>
            <p className="text-[11px] text-[#94a3b8]">
              {step.outcome === "fail" ? `Fix: ${step.fixAction}` : step.detail}
            </p>
          </div>
          <span
            className={
              step.outcome === "pass"
                ? "font-bold text-[#7ede99]"
                : step.outcome === "fail"
                  ? "font-bold text-[#fcc2c7]"
                  : "text-[#94a3b8]"
            }
          >
            {step.outcome === "pass"
              ? "PASS"
              : step.outcome === "fail"
                ? "FAIL · STOP HERE"
                : "SKIPPED"}
          </span>
        </li>
      ))}
    </ol>
  );
}

function FiveNumberCard({
  profile,
  c,
  onDiagnoseWithAgent,
}: {
  readonly profile: AccountProfileDto;
  readonly c: ReturnType<typeof useLabHealthController>;
  readonly onDiagnoseWithAgent: () => void;
}) {
  const benchmark = PLAN_MEDIAN_BENCHMARKS[profile.planTier];
  const verdictCls = c.liveHealth.overallHealthy
    ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-3 py-1 text-[12px] font-bold text-[#125c28]"
    : "rounded-full border border-[#ffc20e] bg-[#fffbeb] px-3 py-1 text-[12px] font-bold text-[#b45309]";
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#cbd5e1] pb-3.5">
        <div>
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Weekly 5-Number Account Health Wizard (Ch 26 · Stop at First &ldquo;No&rdquo;)
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Baseline for <strong>{formatPlanLabel(profile.planTier)}</strong>:{" "}
            {benchmark.viewsLabel} median views, {(benchmark.medianEngagementRate * 100).toFixed(2)}
            % ER.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={verdictCls} data-testid="lab-health-verdict">
            {c.liveHealth.overallHealthy
              ? "All 5 Numbers Healthy"
              : `Stop at #${String(c.liveHealth.firstFailingStep?.order ?? 1)}: ${c.liveHealth.firstFailingStep?.id ?? ""}`}
          </span>
          <Button
            className={BTN_PRIMARY}
            data-testid="lab-health-ask-agent-btn"
            onClick={onDiagnoseWithAgent}
          >
            <SparkleAgentIcon className="h-3.5 w-3.5" />
            <span>Diagnose My Account with Agent</span>
          </Button>
        </div>
      </div>
      <FiveNumberInputsGrid c={c} />
      <FiveNumberStepsList c={c} />
    </section>
  );
}

export function LabHealthSection({
  profile,
  healthHistory,
}: {
  readonly profile: AccountProfileDto;
  readonly healthHistory: HealthHistoryResponseDto;
}) {
  const { askAgent } = useAskAgent();
  const c = useLabHealthController(profile, healthHistory);
  const linkScan = useMemo(
    () => healthHistory.linkScan ?? scanBioAndPinnedLinks({ bioText: profile.bio }),
    [healthHistory.linkScan, profile.bio],
  );
  const handleDiagnoseWithAgent = useCallback(() => {
    askAgent(
      buildLabDiagnoseAgentPrompt("health", "Account Health Audit", {
        planTier: profile.planTier,
        overallHealthy: c.liveHealth.overallHealthy,
        firstFailingStep: c.liveHealth.firstFailingStep?.id ?? "healthy",
      }),
    );
  }, [askAgent, c.liveHealth.firstFailingStep?.id, c.liveHealth.overallHealthy, profile.planTier]);
  return (
    <form className="space-y-5" onSubmit={c.onSubmit}>
      <UnderTheHoodLinkBanner linkScan={linkScan} surface="enamel" />
      <FiveNumberCard c={c} onDiagnoseWithAgent={handleDiagnoseWithAgent} profile={profile} />
      <ShadowbanAuditCard c={c} />
      <section className={`${ENAMEL_CARD} space-y-3 p-5`}>
        <h3 className="text-[15px] font-bold text-white">Saved Weekly Health Audits</h3>
        <HealthHistoryList history={healthHistory.history} />
      </section>
    </form>
  );
}
