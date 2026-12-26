import { useMutation } from "@tanstack/react-query";
import { PLAN_MEDIAN_BENCHMARKS, type PlanTier, evaluateProfileMatch } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { type ProfileAuditResponseDto, formatPlanLabel, runProfileAudit } from "../../lib";

function PremiumReadinessBanner({ planTier }: { readonly planTier: PlanTier }) {
  const benchmark = PLAN_MEDIAN_BENCHMARKS[planTier];
  const isFree = planTier === "free";
  const detail = isFree
    ? "Warning (Ch 24): Free accounts face a ~15-view typical ceiling (<100 median). Practice all 30 days locally, or upgrade to Premium / Premium+ to lift the free throttle."
    : planTier === "premium"
      ? "Ready for distribution: Premium accounts clear the free ceiling (~600 median views benchmark)."
      : "Maximum baseline ready: Premium+ targets >1,550 median views and full Creator Studio tracking.";

  return (
    <div
      className={
        isFree
          ? "rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-4"
          : "rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-4"
      }
      data-testid="premium-readiness-box"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={
            isFree ? "text-[14px] font-bold text-[#b31623]" : "text-[14px] font-bold text-[#125c28]"
          }
        >
          Premium Readiness Check: {formatPlanLabel(planTier)} Plan
        </h3>
        <span className="tnum rounded-full border border-current px-2.5 py-0.5 text-[12px] font-bold">
          Median Baseline: {benchmark.viewsLabel} views
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-[1.5] text-[#0f172a]">{detail}</p>
    </div>
  );
}

interface ProfileChecksProps {
  readonly faceBigger: boolean;
  readonly readerBenefit: boolean;
  readonly pinnedFourLines: boolean;
  readonly topFiveMatch: boolean;
  readonly onFaceChange: (c: CheckedState) => void;
  readonly onBioBenefitChange: (c: CheckedState) => void;
  readonly onPinnedChange: (c: CheckedState) => void;
  readonly onTopFiveChange: (c: CheckedState) => void;
}

function ProfileChecksGrid(p: ProfileChecksProps) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <CheckboxField
        checked={p.faceBigger}
        description="Clear portrait photo, not a distant landscape or logo."
        label="Face bigger than background"
        onCheckedChange={p.onFaceChange}
      />
      <CheckboxField
        checked={p.readerBenefit}
        description="Tells visitors what stories, numbers, or charts they get if they stay."
        label="Bio states reader benefit"
        onCheckedChange={p.onBioBenefitChange}
      />
      <CheckboxField
        checked={p.pinnedFourLines}
        description="Shop window pinned at the top (Day 1 creates this in 10 minutes)."
        label="4-line intro pinned"
        onCheckedChange={p.onPinnedChange}
      />
      <CheckboxField
        checked={p.topFiveMatch}
        description="Recent posts deliver on the promise of your bio and pinned intro."
        label="Top 5 posts match the hook"
        onCheckedChange={p.onTopFiveChange}
      />
    </div>
  );
}

interface ProfileScoreProps {
  readonly result: ProfileAuditResponseDto;
  readonly isPending: boolean;
  readonly scanError: string | null;
  readonly onRunScan: () => void;
}

function ProfileScoreBox({ result, isPending, scanError, onRunScan }: ProfileScoreProps) {
  const bioIssues = result.bioLint?.issues ?? [];
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="tnum text-[14px] font-bold text-[#0f172a]" data-testid="profile-match-score">
          2-Second Profile Match Score: {String(result.score)} / {String(result.total)}
        </p>
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={isPending} onClick={onRunScan}>
          {isPending ? "Scanning…" : "Verify with Profile Scanner"}
        </Button>
      </div>
      {bioIssues.length === 0 ? null : (
        <ul className="mt-2.5 space-y-1 text-[12px] font-medium text-[#b45309]">
          {bioIssues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      {scanError === null ? null : (
        <output className="mt-2 block text-[12px] font-semibold text-[#b31623]" role="alert">
          {scanError}
        </output>
      )}
    </div>
  );
}

function useProfileFlags(
  bio: string,
  pinnedPostPresent: boolean,
  onBioChange: (v: string) => void,
) {
  const [faceBigger, setFaceBigger] = useState(true);
  const [readerBenefit, setReaderBenefit] = useState(bio.trim().length > 0);
  const [pinnedFourLines, setPinnedFourLines] = useState(pinnedPostPresent);
  const [topFiveMatch, setTopFiveMatch] = useState(false);
  const [serverResult, setServerResult] = useState<ProfileAuditResponseDto | null>(null);
  const onFaceChange = useCallback((c: CheckedState) => {
    setFaceBigger(c === true);
    setServerResult(null);
  }, []);
  const onBioBenefitChange = useCallback((c: CheckedState) => {
    setReaderBenefit(c === true);
    setServerResult(null);
  }, []);
  const onPinnedChange = useCallback((c: CheckedState) => {
    setPinnedFourLines(c === true);
    setServerResult(null);
  }, []);
  const onTopFiveChange = useCallback((c: CheckedState) => {
    setTopFiveMatch(c === true);
    setServerResult(null);
  }, []);
  const handleBioChange = useCallback(
    (value: string) => {
      setServerResult(null);
      onBioChange(value);
    },
    [onBioChange],
  );
  return {
    faceBigger,
    readerBenefit,
    pinnedFourLines,
    topFiveMatch,
    serverResult,
    setServerResult,
    onFaceChange,
    onBioBenefitChange,
    onPinnedChange,
    onTopFiveChange,
    handleBioChange,
  };
}

function useProfileScanner(bio: string, f: ReturnType<typeof useProfileFlags>) {
  const [scanError, setScanError] = useState<string | null>(null);
  const localResult = useMemo(
    () =>
      evaluateProfileMatch({
        faceBiggerThanBackground: f.faceBigger,
        readerBenefitBio: f.readerBenefit,
        pinnedFourLines: f.pinnedFourLines,
        topFivePostsMatch: f.topFiveMatch,
        bioText: bio,
      }),
    [bio, f.faceBigger, f.pinnedFourLines, f.readerBenefit, f.topFiveMatch],
  );
  const auditMutation = useMutation({
    mutationFn: runProfileAudit,
    onSuccess: (res) => {
      f.setServerResult(res);
      setScanError(null);
    },
    onError: (err) => {
      setScanError(err instanceof Error ? err.message : "Could not run profile scan.");
    },
  });
  const onRunScan = useCallback(() => {
    auditMutation.mutate({
      faceBiggerThanBackground: f.faceBigger,
      readerBenefitBio: f.readerBenefit,
      pinnedFourLines: f.pinnedFourLines,
      topFivePostsMatch: f.topFiveMatch,
      bioText: bio,
    });
  }, [auditMutation, bio, f.faceBigger, f.pinnedFourLines, f.readerBenefit, f.topFiveMatch]);
  return {
    result: f.serverResult ?? localResult,
    isPending: auditMutation.isPending,
    scanError,
    onRunScan,
  };
}

export interface CalibrationStepProfileProps {
  readonly bio: string;
  readonly planTier: PlanTier;
  readonly pinnedPostPresent: boolean;
  readonly onBioChange: (value: string) => void;
  readonly onBack: () => void;
  readonly onNext: () => void;
}

function ProfileStepFooter({
  onBack,
  onNext,
}: {
  readonly onBack: () => void;
  readonly onNext: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={onBack}>
        Back to S vs F Audit
      </Button>
      <Button className={BTN_PRIMARY} onClick={onNext}>
        <span>Continue to 5-Number Health Check</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

export function CalibrationStepProfile(p: CalibrationStepProfileProps) {
  const f = useProfileFlags(p.bio, p.pinnedPostPresent, p.onBioChange);
  const scan = useProfileScanner(p.bio, f);
  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Step 3 · 2-Second Profile Match (Ch 4) &amp; Premium Readiness (Ch 24)
        </h2>
      </div>
      <div className="space-y-5 p-5">
        <PremiumReadinessBanner planTier={p.planTier} />
        <Field className="space-y-1.5" name="profileMatchBio">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Profile Bio Text</FieldLabel>
          <Textarea
            className={PORCELAIN_TEXTAREA}
            onValueChange={f.handleBioChange}
            placeholder="Write what a stranger gets if they follow you…"
            rows={2}
            value={p.bio}
          />
        </Field>
        <ProfileChecksGrid
          faceBigger={f.faceBigger}
          onBioBenefitChange={f.onBioBenefitChange}
          onFaceChange={f.onFaceChange}
          onPinnedChange={f.onPinnedChange}
          onTopFiveChange={f.onTopFiveChange}
          pinnedFourLines={f.pinnedFourLines}
          readerBenefit={f.readerBenefit}
          topFiveMatch={f.topFiveMatch}
        />
        <ProfileScoreBox
          isPending={scan.isPending}
          onRunScan={scan.onRunScan}
          result={scan.result}
          scanError={scan.scanError}
        />
      </div>
      <ProfileStepFooter onBack={p.onBack} onNext={p.onNext} />
    </section>
  );
}
