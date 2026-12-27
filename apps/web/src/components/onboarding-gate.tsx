import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { type SyntheticEvent, useCallback, useState } from "react";
import type { ProfileResponseDto } from "../lib";
import {
  type SyncedOnboardingSnapshot,
  useOnboardingSyncMutation,
} from "./onboarding-gate-helpers";
import { OnboardingSnapshotCard } from "./onboarding-snapshot-card";
import { OnboardingStep1Form, OnboardingStep2Panel } from "./onboarding-step-panels";
import { BTN_SECONDARY, SKELETON_ENAMEL } from "./ui";

export interface OnboardingGateProps {
  readonly profileData: ProfileResponseDto | undefined;
  readonly onSyncStart: () => void;
  readonly onSyncComplete: () => void;
  readonly onSyncAbort: () => void;
  readonly onFinish: () => void;
  readonly onSkipOffline: () => void;
}

function OnboardingStepTrack({ step, synced }: { readonly step: 1 | 2; readonly synced: boolean }) {
  return (
    <div
      aria-label="Onboarding progress"
      className="flex items-center gap-3 rounded-[8px] border border-[#24345e] bg-[#080e24] px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={
            synced
              ? "inline-block h-3.5 w-3.5 rounded-full bg-[#22b14c]"
              : "inline-block h-4 w-4 rounded-full border-[3px] border-[#1e5bff] bg-white"
          }
        />
        <span className="text-[12px] font-bold text-white">1. Connect &amp; Sync X</span>
      </div>
      <div
        aria-hidden="true"
        className={`h-[3px] flex-1 rounded-full ${synced || step === 2 ? "bg-[#1e5bff]" : "bg-[#24345e]"}`}
      />
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={
            step === 2
              ? "inline-block h-4 w-4 rounded-full border-[3px] border-[#1e5bff] bg-white"
              : "inline-block h-3 w-3 rounded-full bg-[#36497a]"
          }
        />
        <span
          className={
            step === 2
              ? "text-[12px] font-bold text-white"
              : "text-[12px] font-semibold text-[#94a3b8]"
          }
        >
          2. Connect AI Provider
        </span>
      </div>
    </div>
  );
}

function OnboardingGateHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#1e5bff] bg-white"
          />
          <span className="text-[15px] font-bold tracking-[-0.015em] text-white">X-Guru</span>
          <span className="rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]">
            Sync-First Setup
          </span>
        </div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-white">
          Connect X first — see only what wins at your stage
        </h1>
      </div>
      <Link className={BTN_SECONDARY} to="/settings">
        Open Settings
      </Link>
    </header>
  );
}

function hasConfiguredXApi(profileData: ProfileResponseDto | undefined): boolean {
  return (
    profileData?.xApiConfigured === true ||
    profileData?.credentials.hasXApiBearerToken === true ||
    profileData?.credentials.hasXApiUserToken === true
  );
}

function useOnboardingFormFields(initialHandle: string) {
  const [step, setStep] = useState<1 | 2>(1);
  const [handle, setHandle] = useState(initialHandle);
  const [bearerToken, setBearerToken] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<SyncedOnboardingSnapshot | null>(null);
  const [editingCredentials, setEditingCredentials] = useState(false);
  return {
    step,
    setStep,
    handle,
    setHandle,
    bearerToken,
    setBearerToken,
    errorMessage,
    setErrorMessage,
    snapshot,
    setSnapshot,
    editingCredentials,
    setEditingCredentials,
  };
}

function useOnboardingGateController(p: {
  readonly profileData: ProfileResponseDto | undefined;
  readonly onSyncStart: () => void;
  readonly onSyncComplete: () => void;
  readonly onSyncAbort: () => void;
}) {
  const f = useOnboardingFormFields(p.profileData?.profile.handle ?? "");
  const hasExistingCredentials = hasConfiguredXApi(p.profileData);
  const { setErrorMessage, setBearerToken, setSnapshot, setEditingCredentials, snapshot } = f;
  const onSynced = useCallback(
    (nextSnapshot: SyncedOnboardingSnapshot) => {
      setErrorMessage(null);
      setBearerToken("");
      setSnapshot(nextSnapshot);
      setEditingCredentials(false);
      p.onSyncComplete();
    },
    [p, setBearerToken, setEditingCredentials, setErrorMessage, setSnapshot],
  );
  const onError = useCallback(
    (message: string) => {
      setErrorMessage(message);
      if (snapshot === null) p.onSyncAbort();
    },
    [p, setErrorMessage, snapshot],
  );
  const syncMutation = useOnboardingSyncMutation({ onSyncStart: p.onSyncStart, onSynced, onError });
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      setErrorMessage(null);
      syncMutation.mutate({
        bearerToken: f.bearerToken,
        handle: f.handle,
        hasExistingCredentials,
        xApiEnabled: p.profileData?.profile.xApiEnabled ?? true,
      });
    },
    [
      f.bearerToken,
      f.handle,
      hasExistingCredentials,
      p.profileData?.profile.xApiEnabled,
      setErrorMessage,
      syncMutation,
    ],
  );
  return { ...f, hasExistingCredentials, isPending: syncMutation.isPending, handleSubmit };
}

function Step1OfflineFooter({ onSkipOffline }: { readonly onSkipOffline: () => void }) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#24345e] pt-3 text-[12px] text-[#94a3b8]">
      <span>Local-first SQLite · deterministic linters &amp; charts also work offline.</span>
      <Button
        className="cursor-pointer rounded-[4px] border border-transparent px-2 py-1 text-[12px] font-semibold text-[#94a3b8] underline underline-offset-2 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
        data-testid="onboarding-skip-offline-btn"
        onClick={onSkipOffline}
      >
        Continue offline without syncing
      </Button>
    </footer>
  );
}

function Step1Container(p: {
  readonly c: ReturnType<typeof useOnboardingGateController>;
  readonly maskedBearerToken: string | null;
  readonly onFinish: () => void;
  readonly onSkipOffline: () => void;
}) {
  const { c } = p;
  const goStep2 = useCallback(() => {
    c.setStep(2);
  }, [c]);
  const editCreds = useCallback(() => {
    c.setEditingCredentials(true);
  }, [c]);
  return (
    <div className="space-y-4">
      {c.snapshot === null || c.editingCredentials ? (
        <OnboardingStep1Form
          bearerToken={c.bearerToken}
          errorMessage={c.errorMessage}
          handle={c.handle}
          hasExistingCredentials={c.hasExistingCredentials}
          isPending={c.isPending}
          maskedBearerToken={p.maskedBearerToken}
          onHandleChange={c.setHandle}
          onSubmit={c.handleSubmit}
          onTokenChange={c.setBearerToken}
        />
      ) : null}
      {c.snapshot === null ? null : (
        <OnboardingSnapshotCard
          onContinueStep2={goStep2}
          onEditCredentials={editCreds}
          onEnterCockpit={p.onFinish}
          snapshot={c.snapshot}
        />
      )}
      <Step1OfflineFooter onSkipOffline={p.onSkipOffline} />
    </div>
  );
}

export function OnboardingBootSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading X-Guru workspace"
      className="min-h-screen bg-[#0b1230] px-4 py-8 text-[#f8fafc] lg:px-6 lg:py-10"
      data-testid="app-boot-skeleton"
    >
      <div className="mx-auto w-full max-w-[860px] space-y-5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#1e5bff] bg-white"
          />
          <span className="text-[15px] font-bold tracking-[-0.015em] text-white">X-Guru</span>
          <span className="rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]">
            Loading Profile &amp; Stage…
          </span>
        </div>
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-6 w-64 ${SKELETON_ENAMEL}`} />
          <div className={`h-4 w-96 max-w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-40 w-full ${SKELETON_ENAMEL}`} />
        </div>
      </div>
    </div>
  );
}

export function OnboardingGate(props: OnboardingGateProps) {
  const { profileData, onFinish, onSkipOffline } = props;
  const c = useOnboardingGateController(props);
  const goStep1 = useCallback(() => {
    c.setStep(1);
  }, [c]);
  return (
    <div
      className="min-h-screen bg-[#0b1230] px-4 py-8 text-[#f8fafc] lg:px-6 lg:py-10"
      data-testid="onboarding-gate"
    >
      <div className="mx-auto w-full max-w-[860px] space-y-5">
        <OnboardingGateHeader />
        <OnboardingStepTrack step={c.step} synced={c.snapshot !== null} />
        {c.step === 1 ? (
          <Step1Container
            c={c}
            maskedBearerToken={profileData?.credentials.maskedBearerToken ?? null}
            onFinish={onFinish}
            onSkipOffline={onSkipOffline}
          />
        ) : (
          <OnboardingStep2Panel onBack={goStep1} onFinish={onFinish} />
        )}
      </div>
    </div>
  );
}
