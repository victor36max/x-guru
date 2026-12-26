import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type CreatorStudioApplicationStatus,
  type CreatorStudioPayoutEntry,
  evaluateCreatorStudioReadiness,
} from "@x-guru/core";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  type AccountProfileDto,
  type HealthHistoryResponseDto,
  queryKeys,
  saveHealthAudit,
  useCheckedToggle,
} from "../../lib";
import { buildMergedHealthAuditPayload } from "./lab-health-payload";

export interface StoredPayoutEntry extends CreatorStudioPayoutEntry {
  readonly id: string;
}

function parseDateToMs(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  const parsed = Date.parse(`${trimmed}T00:00:00.000Z`);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function normalizePayoutEntries(
  raw: readonly CreatorStudioPayoutEntry[] | undefined,
): readonly StoredPayoutEntry[] {
  if (raw === undefined || raw.length === 0) return [];
  return raw.map((entry, idx) => ({
    ...entry,
    id: entry.id ?? `payout-${entry.paidAt}-${String(entry.amountUsd)}-${String(idx + 1)}`,
  }));
}

function resolveNextAppStatus(
  appealUsed: boolean,
  rejectedAt: string | null,
  previous: CreatorStudioApplicationStatus | undefined,
): CreatorStudioApplicationStatus {
  if (appealUsed) return "appealing";
  if (rejectedAt !== null) return "rejected";
  return previous === "approved" || previous === "pending" ? previous : "not_applied";
}

interface MonetizationSaveInput {
  readonly parsedImpressions: number;
  readonly ageCountryOk: boolean;
  readonly originalPostsOnly: boolean;
  readonly identityVerified: boolean;
  readonly payoutConnected: boolean;
  readonly lastRejectionDate: string;
  readonly appealUsed: boolean;
  readonly retryEligibleAtMs: number | undefined;
  readonly nowMs: number;
}

function useCreatorStudioSave(
  healthHistory: HealthHistoryResponseDto,
  input: MonetizationSaveInput,
  onSaved: () => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payoutsOverride: readonly StoredPayoutEntry[]) => {
      const latestCs = healthHistory.latest?.creatorStudioJson;
      const trimmedRejection = input.lastRejectionDate.trim();
      const rejectedAt = trimmedRejection.length > 0 ? trimmedRejection : null;
      const appealSubmittedAt = input.appealUsed
        ? (latestCs?.appealSubmittedAt ?? new Date(input.nowMs).toISOString().slice(0, 10))
        : null;
      const retryEligibleDate =
        input.retryEligibleAtMs === undefined
          ? null
          : new Date(input.retryEligibleAtMs).toISOString().slice(0, 10);
      return saveHealthAudit(
        buildMergedHealthAuditPayload(healthHistory.latest, {
          verifiedHomeImpressions90d: input.parsedImpressions,
          ageAndCountryEligible: input.ageCountryOk,
          originalPostsOnly: input.originalPostsOnly,
          identityVerified: input.identityVerified,
          payoutAccountConnected: input.payoutConnected,
          applicationStatus: resolveNextAppStatus(
            input.appealUsed,
            rejectedAt,
            latestCs?.applicationStatus,
          ),
          rejectedAt,
          appealSubmittedAt,
          retryEligibleDate,
          payouts: payoutsOverride,
        }),
      );
    },
    onSuccess: () => {
      onSaved();
      void queryClient.invalidateQueries({ queryKey: queryKeys.healthHistory });
    },
    onError: (err) => {
      onErr(err instanceof Error ? err.message : "Could not save Creator Studio state.");
    },
  });
}

function useMonetizationInputs(
  latestCs: NonNullable<HealthHistoryResponseDto["latest"]>["creatorStudioJson"],
) {
  const [verifiedImpressions, setVerifiedImpressions] = useState(() =>
    String(latestCs?.verifiedHomeImpressions90d ?? 0),
  );
  const [ageCountryOk, setAgeCountryOk] = useState(latestCs?.ageAndCountryEligible ?? true);
  const [originalPostsOnly, setOriginalPostsOnly] = useState(latestCs?.originalPostsOnly ?? true);
  const [identityVerified, setIdentityVerified] = useState(latestCs?.identityVerified ?? false);
  const [payoutConnected, setPayoutConnected] = useState(latestCs?.payoutAccountConnected ?? false);
  const [lastRejectionDate, setLastRejectionDate] = useState(
    () => latestCs?.rejectedAt?.slice(0, 10) ?? "",
  );
  const [appealUsed, setAppealUsed] = useState(latestCs?.appealSubmittedAt !== undefined);
  const [payouts, setPayouts] = useState<readonly StoredPayoutEntry[]>(() =>
    normalizePayoutEntries(latestCs?.payouts),
  );
  const onIdentityToggle = useCheckedToggle(setIdentityVerified);
  const onPayoutToggle = useCheckedToggle(setPayoutConnected);
  const onAgeCountryToggle = useCheckedToggle(setAgeCountryOk);
  const onOriginalPostsToggle = useCheckedToggle(setOriginalPostsOnly);
  const onAppealUsedToggle = useCheckedToggle(setAppealUsed);
  return {
    verifiedImpressions,
    setVerifiedImpressions,
    parsedImpressions: Math.max(0, Number(verifiedImpressions) || 0),
    ageCountryOk,
    originalPostsOnly,
    identityVerified,
    payoutConnected,
    lastRejectionDate,
    setLastRejectionDate,
    appealUsed,
    payouts,
    setPayouts,
    onIdentityToggle,
    onPayoutToggle,
    onAgeCountryToggle,
    onOriginalPostsToggle,
    onAppealUsedToggle,
  };
}

function usePayoutCallbacks(
  payouts: readonly StoredPayoutEntry[],
  setPayouts: (next: readonly StoredPayoutEntry[]) => void,
  mutate: (next: readonly StoredPayoutEntry[]) => void,
  nowMs: number,
) {
  const nextIdRef = useRef(payouts.length + 1);
  const onSaveReadiness = useCallback(() => {
    mutate(payouts);
  }, [mutate, payouts]);
  const onAddPayoutPeriod = useCallback(
    (entry: {
      readonly periodLabel: string;
      readonly payoutUsd: number;
      readonly impressions: number;
    }) => {
      const id = `payout-${String(nowMs)}-${String(nextIdRef.current++)}`;
      const next: readonly StoredPayoutEntry[] = [
        ...payouts,
        {
          id,
          paidAt: entry.periodLabel,
          amountUsd: entry.payoutUsd,
          impressions: entry.impressions,
        },
      ];
      setPayouts(next);
      mutate(next);
    },
    [mutate, nowMs, payouts, setPayouts],
  );
  const onRemovePayoutPeriod = useCallback(
    (id: string) => {
      const next = payouts.filter((entry) => entry.id !== id);
      setPayouts(next);
      mutate(next);
    },
    [mutate, payouts, setPayouts],
  );
  return { onSaveReadiness, onAddPayoutPeriod, onRemovePayoutPeriod };
}

export function useMonetizationState(
  profile: AccountProfileDto,
  healthHistory: HealthHistoryResponseDto,
  nowMs: number,
) {
  const f = useMonetizationInputs(healthHistory.latest?.creatorStudioJson);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const readiness = useMemo(
    () =>
      evaluateCreatorStudioReadiness(
        {
          planTier: profile.planTier,
          subscriptionActive: profile.planTier !== "free",
          verifiedFollowers: profile.verifiedFollowerCount,
          verifiedHomeTimelineOriginalImpressions90d: f.parsedImpressions,
          ageYears: f.ageCountryOk ? 21 : 17,
          eligibleCountry: f.ageCountryOk,
          originalPostsOnly: f.originalPostsOnly,
          identityCheckCompleted: f.identityVerified,
          payoutAccountConnected: f.payoutConnected,
          appealUsed: f.appealUsed,
          lastRejectionAtMs: parseDateToMs(f.lastRejectionDate),
        },
        nowMs,
      ),
    [f, nowMs, profile.planTier, profile.verifiedFollowerCount],
  );
  const onSaved = useCallback(() => {
    setSavedMsg("Saved Creator Studio readiness & Day-0 paperwork status.");
    setErrorMsg(null);
  }, []);
  const saveMutation = useCreatorStudioSave(
    healthHistory,
    { ...f, retryEligibleAtMs: readiness.retryTracker.retryEligibleAtMs, nowMs },
    onSaved,
    setErrorMsg,
  );
  const actions = usePayoutCallbacks(f.payouts, f.setPayouts, saveMutation.mutate, nowMs);
  return {
    ...f,
    ...actions,
    readiness,
    savedMsg,
    errorMsg,
    isPending: saveMutation.isPending,
  };
}
