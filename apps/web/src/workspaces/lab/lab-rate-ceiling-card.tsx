import {
  OFFICIAL_X_RATE_CEILINGS,
  type PlanTier,
  VOLUME_CADENCE_LADDER,
  checkOfficialRateCeilings,
  evaluateVolumeCadenceLadder,
} from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useMemo, useState } from "react";
import { ENAMEL_CARD, PORCELAIN_INPUT } from "../../components/ui";

function EnamelNumberInput({
  name,
  label,
  value,
  onChange,
}: {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
}) {
  return (
    <Field className="space-y-1" name={name}>
      <FieldLabel className="block text-[12px] font-semibold text-[#dbe4f5]">{label}</FieldLabel>
      <Input
        className={`${PORCELAIN_INPUT} tnum`}
        min={0}
        onValueChange={onChange}
        type="number"
        value={value}
      />
    </Field>
  );
}

function RateCeilingHeader({
  isVerified,
  repliesToday,
  healthy,
}: {
  readonly isVerified: boolean;
  readonly repliesToday: number;
  readonly healthy: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-[15px] font-bold text-white">
          Official X Rate-Ceiling Monitor &amp; Cadence Ladder (Ch 26)
        </h2>
        <p className="mt-0.5 text-[12px] text-[#94a3b8]">
          {isVerified
            ? `Verified: ${String(OFFICIAL_X_RATE_CEILINGS.verified.totalUpdatesPerDay)} updates/day (${String(OFFICIAL_X_RATE_CEILINGS.verified.maxUpdatesPerHalfHourWindow)}/30m).`
            : `Unverified: ${String(OFFICIAL_X_RATE_CEILINGS.unverified.originalPostsPerDay)} posts + ${String(OFFICIAL_X_RATE_CEILINGS.unverified.repliesPerDay)} replies/day.`}
        </p>
      </div>
      <span
        className={
          healthy
            ? "tnum rounded-full border border-[#22b14c] bg-[#080e24] px-3 py-1 text-[12px] font-bold text-[#7ede99]"
            : "tnum rounded-full border border-[#ffc20e] bg-[#080e24] px-3 py-1 text-[12px] font-bold text-[#fde07a]"
        }
      >
        Replies Today: {String(repliesToday)} / 80
      </span>
    </div>
  );
}

function RateCeilingInputs({
  originalPostsToday,
  setOriginalPostsToday,
  updates30m,
  setUpdates30m,
  daysAtStep,
  setDaysAtStep,
}: {
  readonly originalPostsToday: string;
  readonly setOriginalPostsToday: (v: string) => void;
  readonly updates30m: string;
  readonly setUpdates30m: (v: string) => void;
  readonly daysAtStep: string;
  readonly setDaysAtStep: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <EnamelNumberInput
        label="Original Posts Today"
        name="rateOrigPosts"
        onChange={setOriginalPostsToday}
        value={originalPostsToday}
      />
      <EnamelNumberInput
        label="Updates in Last 30m"
        name="rateUpdates30m"
        onChange={setUpdates30m}
        value={updates30m}
      />
      <EnamelNumberInput
        label="Days at Current Cadence"
        name="cadenceDays"
        onChange={setDaysAtStep}
        value={daysAtStep}
      />
    </div>
  );
}

function useRateAndCadence(planTier: PlanTier, repliesToday: number, baselineMedianViews: number) {
  const [originalPostsToday, setOriginalPostsToday] = useState("2");
  const [updates30m, setUpdates30m] = useState("6");
  const [daysAtStep, setDaysAtStep] = useState("10");
  const isVerified = planTier !== "free";
  const postsNum = Math.max(0, Number(originalPostsToday) || 0);
  const rateCheck = useMemo(
    () =>
      checkOfficialRateCeilings({
        isVerified,
        originalPostsToday: postsNum,
        repliesToday,
        updatesLast30Minutes: Math.max(0, Number(updates30m) || 0),
      }),
    [isVerified, postsNum, repliesToday, updates30m],
  );
  const cadence = useMemo(
    () =>
      evaluateVolumeCadenceLadder({
        currentDailyPosts: Math.max(1, postsNum),
        daysAtCurrentStep: Math.max(0, Number(daysAtStep) || 0),
        currentStepMedianViews: baselineMedianViews,
      }),
    [baselineMedianViews, daysAtStep, postsNum],
  );
  return {
    originalPostsToday,
    setOriginalPostsToday,
    updates30m,
    setUpdates30m,
    daysAtStep,
    setDaysAtStep,
    isVerified,
    rateCheck,
    cadence,
  };
}

export function RateCeilingMonitorCard({
  planTier,
  repliesToday,
  baselineMedianViews,
}: {
  readonly planTier: PlanTier;
  readonly repliesToday: number;
  readonly baselineMedianViews: number;
}) {
  const s = useRateAndCadence(planTier, repliesToday, baselineMedianViews);
  return (
    <section className={`${ENAMEL_CARD} space-y-4 p-5`}>
      <RateCeilingHeader
        healthy={s.rateCheck.withinOfficialCeilings && s.rateCheck.behavioralReplyStatus === "ok"}
        isVerified={s.isVerified}
        repliesToday={repliesToday}
      />
      <RateCeilingInputs
        daysAtStep={s.daysAtStep}
        originalPostsToday={s.originalPostsToday}
        setDaysAtStep={s.setDaysAtStep}
        setOriginalPostsToday={s.setOriginalPostsToday}
        setUpdates30m={s.setUpdates30m}
        updates30m={s.updates30m}
      />
      <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[12px] text-[#dbe4f5]">
        <p className="font-bold text-white">
          Cadence Ladder ({VOLUME_CADENCE_LADDER.join("/day -> ")}/day):{" "}
          {String(s.cadence.currentRungPostsPerDay)}/day
        </p>
        <p className="mt-1">{s.cadence.guidance}</p>
      </div>
      {s.rateCheck.warnings.length === 0 ? null : (
        <ul
          className="space-y-1 rounded-[6px] border border-[#e21d2d] bg-[#080e24] p-3 text-[12px] font-semibold text-[#fcc2c7]"
          role="alert"
        >
          {s.rateCheck.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
