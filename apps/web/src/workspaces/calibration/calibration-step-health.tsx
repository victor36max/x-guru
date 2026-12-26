import { ACCOUNT_STAGES } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
} from "../../components/ui";
import { type SaveHealthAuditResponseDto, formatStageLabel } from "../../lib";
import {
  type CalibrationStepHealthProps,
  useHealthFields,
  useHealthMutations,
} from "./calibration-health-hooks";

export type { CalibrationStepHealthProps } from "./calibration-health-hooks";

const STAGE_ITEMS = ACCOUNT_STAGES.map((stage) => ({
  value: stage,
  label: formatStageLabel(stage),
}));

interface NumericInputsProps {
  readonly medianViews: string;
  readonly engagementRatePct: string;
  readonly profileVisitsWeekly: string;
  readonly newFollowersWeekly: string;
  readonly onMedianChange: (v: string) => void;
  readonly onEngagementChange: (v: string) => void;
  readonly onVisitsChange: (v: string) => void;
  readonly onFollowersChange: (v: string) => void;
}

function HealthNumericInputs(p: NumericInputsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field className="space-y-1.5" name="healthMedianViews">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>2. Median Views per Post</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onMedianChange}
          type="number"
          value={p.medianViews}
        />
      </Field>
      <Field className="space-y-1.5" name="healthEngagementPct">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>3. Engagement Rate (%)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onEngagementChange}
          step="0.1"
          type="number"
          value={p.engagementRatePct}
        />
      </Field>
      <Field className="space-y-1.5" name="healthProfileVisits">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>4. Weekly Profile Visits</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onVisitsChange}
          type="number"
          value={p.profileVisitsWeekly}
        />
      </Field>
      <Field className="space-y-1.5" name="healthNewFollowers">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>5. Weekly New Followers</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onFollowersChange}
          type="number"
          value={p.newFollowersWeekly}
        />
      </Field>
    </div>
  );
}

function HealthReportPanel({ result }: { readonly result: SaveHealthAuditResponseDto }) {
  const firstFail = result.healthReport.firstFailingStep;
  return (
    <div
      className="rounded-[6px] border border-[#24345e] bg-[#0b1230] p-4 text-[#f8fafc]"
      data-testid="health-report-box"
    >
      <p className="text-[14px] font-bold text-white">
        {result.healthReport.overallHealthy
          ? "All 5 Numbers Healthy"
          : `First Failing Step: #${String(firstFail?.order ?? 1)} — ${firstFail?.label ?? ""}`}
      </p>
      {firstFail === undefined ? null : (
        <p className="mt-1 text-[13px] text-[#fde07a]">Immediate Fix: {firstFail.fixAction}</p>
      )}
      <ol className="mt-3 space-y-1.5 text-[12px]">
        {result.healthReport.steps.map((step) => (
          <li
            key={step.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-3 py-2"
          >
            <span className="font-semibold text-[#f8fafc]">
              {String(step.order)}. {step.label}
            </span>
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
                  ? "FAIL (STOP HERE)"
                  : "SKIPPED"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface HealthBodyProps {
  readonly f: ReturnType<typeof useHealthFields>;
  readonly followerCount: number;
  readonly evalPending: boolean;
  readonly healthResult: SaveHealthAuditResponseDto | null;
  readonly errorMessage: string | null;
  readonly onEvaluate: () => void;
}

function HealthChecksGrid({ f }: { readonly f: ReturnType<typeof useHealthFields> }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <CheckboxField
        checked={f.hasLabelsOrNotices}
        label="1. Active X labels or account notices present"
        onCheckedChange={f.onLabelsToggle}
      />
      <CheckboxField
        checked={f.nonFollowerReplies}
        label="3b. Receiving replies from non-followers"
        onCheckedChange={f.onNonFollowerToggle}
      />
      <CheckboxField
        checked={f.profileVisitsGrowing}
        label="4b. Profile visits growing week-over-week"
        onCheckedChange={f.onVisitsGrowingToggle}
      />
      <CheckboxField
        checked={f.followersRising}
        label="5b. New followers rising weekly"
        onCheckedChange={f.onFollowersRisingToggle}
      />
    </div>
  );
}

function HealthStepBody(p: HealthBodyProps) {
  return (
    <div className="space-y-5 p-5">
      <HealthNumericInputs
        engagementRatePct={p.f.engagementRatePct}
        medianViews={p.f.medianViews}
        newFollowersWeekly={p.f.newFollowersWeekly}
        onEngagementChange={p.f.setEngagementRatePct}
        onFollowersChange={p.f.setNewFollowersWeekly}
        onMedianChange={p.f.setMedianViews}
        onVisitsChange={p.f.setProfileVisitsWeekly}
        profileVisitsWeekly={p.f.profileVisitsWeekly}
      />
      <HealthChecksGrid f={p.f} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
        <div className="w-full max-w-[260px]">
          <SelectField
            description={`Recommended from ${String(p.followerCount)} followers.`}
            items={STAGE_ITEMS}
            label="Starting Growth Stage"
            onValueChange={p.f.onStageSelect}
            value={p.f.selectedStage}
          />
        </div>
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.evalPending} onClick={p.onEvaluate}>
          {p.evalPending ? "Evaluating…" : "Run 5-Number Health Check"}
        </Button>
      </div>
      {p.healthResult === null ? null : <HealthReportPanel result={p.healthResult} />}
      {p.errorMessage === null ? null : (
        <output className="block text-[13px] font-semibold text-[#b31623]" role="alert">
          {p.errorMessage}
        </output>
      )}
    </div>
  );
}

function HealthStepFooter({
  onBack,
  onFinish,
  isPending,
}: {
  readonly onBack: () => void;
  readonly onFinish: () => void;
  readonly isPending: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={onBack}>
        Back to Profile Match
      </Button>
      <Button className={BTN_PRIMARY} disabled={isPending} onClick={onFinish}>
        <span>{isPending ? "Saving…" : "Complete Calibration & Start Day 1"}</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function useHealthStepController(props: CalibrationStepHealthProps) {
  const [healthResult, setHealthResult] = useState<SaveHealthAuditResponseDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearResult = useCallback(() => {
    setHealthResult(null);
  }, []);
  const f = useHealthFields(props.initialMedianViews, props.initialStage, clearResult);
  const onResult = useCallback((res: SaveHealthAuditResponseDto) => {
    setHealthResult(res);
    setErrorMessage(null);
  }, []);
  const { evalMutation, finishMutation } = useHealthMutations(
    {
      handle: props.handle,
      planTier: props.planTier,
      followerCount: props.followerCount,
      bio: props.bio,
      ...f,
    },
    healthResult !== null,
    onResult,
    setErrorMessage,
    props.onFinished,
  );
  const onEvaluate = useCallback(() => {
    setErrorMessage(null);
    evalMutation.mutate();
  }, [evalMutation]);
  const onFinish = useCallback(() => {
    setErrorMessage(null);
    finishMutation.mutate();
  }, [finishMutation]);
  return {
    f,
    healthResult,
    errorMessage,
    evalPending: evalMutation.isPending,
    finishPending: finishMutation.isPending,
    onEvaluate,
    onFinish,
  };
}

export function CalibrationStepHealth(props: CalibrationStepHealthProps) {
  const c = useHealthStepController(props);
  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Step 4 · 5-Number Health Check (Ch 26) &amp; Stage Handoff to Day 1
        </h2>
      </div>
      <HealthStepBody
        errorMessage={c.errorMessage}
        evalPending={c.evalPending}
        f={c.f}
        followerCount={props.followerCount}
        healthResult={c.healthResult}
        onEvaluate={c.onEvaluate}
      />
      <HealthStepFooter isPending={c.finishPending} onBack={props.onBack} onFinish={c.onFinish} />
    </section>
  );
}
