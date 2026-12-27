import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { PlanTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useState } from "react";
import { BTN_SECONDARY, SKELETON_ENAMEL } from "../components/ui";
import {
  type AccountProfileDto,
  fetchProfile,
  fetchXApiStatus,
  queryKeys,
  recommendStageFromFollowers,
  useAgentCalibrationStep,
  useAgentRouteTab,
} from "../lib";
import {
  type CalibrationImportOutcome,
  CalibrationStepAudit,
  CalibrationStepHealth,
  CalibrationStepImport,
  CalibrationStepProfile,
} from "./calibration/index";

type CalibrationStepNumber = 1 | 2 | 3 | 4;

const CALIBRATION_STATIONS: readonly {
  readonly step: CalibrationStepNumber;
  readonly label: string;
}[] = [
  { step: 1, label: "1. Source" },
  { step: 2, label: "2. S/F Audit" },
  { step: 3, label: "3. Profile & Plan" },
  { step: 4, label: "4. Health & Day 1" },
];

function CalibrationTrack({ currentStep }: { readonly currentStep: CalibrationStepNumber }) {
  return (
    <nav
      aria-label="Calibration steps"
      className="rounded-[8px] border border-[#24345e] bg-[#111b3e] px-5 py-4"
    >
      <ol className="flex items-start justify-between gap-0">
        {CALIBRATION_STATIONS.map((station, index) => {
          const isLast = index === CALIBRATION_STATIONS.length - 1;
          const isDone = currentStep > station.step;
          const isCurrent = currentStep === station.step;
          const dotClass = isDone
            ? "block h-3.5 w-3.5 rounded-full border-[3px] border-[#22b14c] bg-[#22b14c]"
            : isCurrent
              ? "block h-[18px] w-[18px] -translate-y-[2px] rounded-full border-[4px] border-[#1e5bff] bg-white"
              : "block h-3.5 w-3.5 rounded-full border-[3px] border-[#36497a] bg-[#0b1230]";
          const labelClass = isCurrent
            ? "mt-2 text-center text-[11px] font-bold text-[#f8fafc]"
            : isDone
              ? "mt-2 text-center text-[11px] font-semibold text-[#7ede99]"
              : "mt-2 text-center text-[11px] font-medium text-[#94a3b8]";
          return (
            <li
              key={station.step}
              className={isLast ? "flex items-start" : "flex flex-1 items-start"}
            >
              <div className="flex flex-col items-center">
                <span aria-current={isCurrent ? "step" : undefined} className={dotClass} />
                <span className={labelClass}>{station.label}</span>
              </div>
              {isLast ? null : (
                <div
                  aria-hidden="true"
                  className={
                    isDone
                      ? "mx-1 mt-[5px] h-1 min-w-[10px] flex-1 rounded-full bg-[#22b14c] sm:mx-2"
                      : "mx-1 mt-[5px] h-1 min-w-[10px] flex-1 rounded-full bg-[#24345e] sm:mx-2"
                  }
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function useStepNavigation() {
  const navigate = useNavigate();
  const [step, setStep] = useState<CalibrationStepNumber>(1);
  const handleRouteTab = useCallback((tab: string) => {
    const parsed = Number(tab);
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4) {
      setStep(parsed);
    }
  }, []);
  useAgentCalibrationStep(setStep);
  useAgentRouteTab("/calibration", handleRouteTab);
  const goStep1 = useCallback(() => {
    setStep(1);
  }, []);
  const goStep2 = useCallback(() => {
    setStep(2);
  }, []);
  const goStep3 = useCallback(() => {
    setStep(3);
  }, []);
  const goStep4 = useCallback(() => {
    setStep(4);
  }, []);
  const onFinished = useCallback(() => {
    void navigate({ to: "/" });
  }, [navigate]);
  return { step, setStep, goStep1, goStep2, goStep3, goStep4, onFinished };
}

function useWizardData(
  initialProfile: AccountProfileDto,
  setStep: (s: CalibrationStepNumber) => void,
) {
  const [handle, setHandle] = useState(initialProfile.handle);
  const [planTier, setPlanTier] = useState<PlanTier>(initialProfile.planTier);
  const [followerCount, setFollowerCount] = useState(String(initialProfile.followerCount));
  const [bio, setBio] = useState(initialProfile.bio);
  const [pastedPostsText, setPastedPostsText] = useState("");
  const [auditedPosts, setAuditedPosts] = useState<readonly string[]>([]);
  const [pinnedPostPresent, setPinnedPostPresent] = useState(initialProfile.pinnedPostId !== null);
  const [medianViewsHint, setMedianViewsHint] = useState(0);

  const onImportCompleted = useCallback(
    (outcome: CalibrationImportOutcome) => {
      setHandle(outcome.handle);
      setPlanTier(outcome.planTier);
      setFollowerCount(String(outcome.followerCount));
      setBio(outcome.bio);
      setAuditedPosts(outcome.posts);
      setPinnedPostPresent(outcome.pinnedPostPresent);
      setMedianViewsHint(outcome.medianViewsHint);
      setStep(2);
    },
    [setStep],
  );
  return {
    handle,
    setHandle,
    planTier,
    setPlanTier,
    followerCount,
    setFollowerCount,
    bio,
    setBio,
    pastedPostsText,
    setPastedPostsText,
    auditedPosts,
    pinnedPostPresent,
    medianViewsHint,
    onImportCompleted,
  };
}

interface WizardFlowProps {
  readonly initialProfile: AccountProfileDto;
  readonly xApiEnabled: boolean;
}

function CalibrationWizardFlow({ initialProfile, xApiEnabled }: WizardFlowProps) {
  const nav = useStepNavigation();
  const d = useWizardData(initialProfile, nav.setStep);
  const parsedFollowers = Math.max(0, Math.floor(Number(d.followerCount) || 0));

  return (
    <>
      <CalibrationTrack currentStep={nav.step} />
      {nav.step === 1 ? (
        <CalibrationStepImport
          bio={d.bio}
          followerCount={d.followerCount}
          handle={d.handle}
          onBioChange={d.setBio}
          onCompleteStep={d.onImportCompleted}
          onFollowerCountChange={d.setFollowerCount}
          onHandleChange={d.setHandle}
          onPastedPostsChange={d.setPastedPostsText}
          onPlanTierChange={d.setPlanTier}
          pastedPostsText={d.pastedPostsText}
          planTier={d.planTier}
          xApiEnabled={xApiEnabled}
        />
      ) : nav.step === 2 ? (
        <CalibrationStepAudit onBack={nav.goStep1} onNext={nav.goStep3} posts={d.auditedPosts} />
      ) : nav.step === 3 ? (
        <CalibrationStepProfile
          bio={d.bio}
          onBack={nav.goStep2}
          onBioChange={d.setBio}
          onNext={nav.goStep4}
          pinnedPostPresent={d.pinnedPostPresent}
          planTier={d.planTier}
        />
      ) : (
        <CalibrationStepHealth
          bio={d.bio}
          followerCount={parsedFollowers}
          handle={d.handle}
          initialMedianViews={d.medianViewsHint}
          initialStage={recommendStageFromFollowers(parsedFollowers)}
          onBack={nav.goStep3}
          onFinished={nav.onFinished}
          planTier={d.planTier}
        />
      )}
    </>
  );
}

function CalibrationErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load account baseline for calibration.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function CalibrationWorkspace() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 15_000,
    retryOnMount: false,
  });
  const xapiQuery = useQuery({
    queryKey: queryKeys.xapiStatus,
    queryFn: fetchXApiStatus,
    staleTime: 15_000,
  });
  const handleRetryLoad = useCallback(() => {
    void profileQuery.refetch();
    void xapiQuery.refetch();
  }, [profileQuery, xapiQuery]);
  const xApiEnabled =
    xapiQuery.data?.xApiEnabled ?? profileQuery.data?.profile.xApiEnabled ?? false;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Day-Zero Calibration
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">
          3-minute baseline audit: optional 2-call X API import or 100% manual offline flow → Day 1.
        </p>
      </div>
      {profileQuery.isError ? <CalibrationErrorBanner onRetry={handleRetryLoad} /> : null}
      {profileQuery.isLoading || profileQuery.data === undefined ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-8 w-64 ${SKELETON_ENAMEL}`} />
          <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <CalibrationWizardFlow
          initialProfile={profileQuery.data.profile}
          xApiEnabled={xApiEnabled}
        />
      )}
    </div>
  );
}
