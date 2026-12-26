import { useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluateCreatorStudioReadiness } from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useMemo, useState } from "react";
import {
  type AccountProfileDto,
  type HealthHistoryResponseDto,
  queryKeys,
  saveHealthAudit,
} from "../../lib";

function useCreatorStudioSave(
  healthHistory: HealthHistoryResponseDto,
  payload: {
    readonly parsedImpressions: number;
    readonly ageCountryOk: boolean;
    readonly identityVerified: boolean;
    readonly payoutConnected: boolean;
  },
  onSaved: () => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      saveHealthAudit({
        hasLabelsOrNotices: healthHistory.latest?.hasLabelsOrNotices ?? false,
        medianViewsPerPost: healthHistory.latest?.medianViewsPerPost ?? 0,
        engagementRatePct: healthHistory.latest?.engagementRatePct ?? 0,
        nonFollowerRepliesPresent: healthHistory.latest?.nonFollowerRepliesPresent ?? true,
        profileVisitsWeekly: healthHistory.latest?.profileVisitsWeekly ?? 0,
        profileVisitsGrowing: healthHistory.latest?.profileVisitsGrowing ?? false,
        newFollowersWeekly: healthHistory.latest?.newFollowersWeekly ?? 0,
        followersRisingWeekly: healthHistory.latest?.followersRisingWeekly ?? false,
        verifiedHomeImpressions90d: payload.parsedImpressions,
        ageAndCountryEligible: payload.ageCountryOk,
        identityVerified: payload.identityVerified,
        payoutAccountConnected: payload.payoutConnected,
      }),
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
  const [identityVerified, setIdentityVerified] = useState(latestCs?.identityVerified ?? false);
  const [payoutConnected, setPayoutConnected] = useState(latestCs?.payoutAccountConnected ?? false);
  const onIdentityToggle = useCallback((c: CheckedState) => {
    setIdentityVerified(c === true);
  }, []);
  const onPayoutToggle = useCallback((c: CheckedState) => {
    setPayoutConnected(c === true);
  }, []);
  const onAgeCountryToggle = useCallback((c: CheckedState) => {
    setAgeCountryOk(c === true);
  }, []);
  return {
    verifiedImpressions,
    setVerifiedImpressions,
    parsedImpressions: Math.max(0, Number(verifiedImpressions) || 0),
    ageCountryOk,
    identityVerified,
    payoutConnected,
    onIdentityToggle,
    onPayoutToggle,
    onAgeCountryToggle,
  };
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
          originalPostsOnly: true,
          identityCheckCompleted: f.identityVerified,
          payoutAccountConnected: f.payoutConnected,
        },
        nowMs,
      ),
    [f, nowMs, profile.planTier, profile.verifiedFollowerCount],
  );
  const onSaved = useCallback(() => {
    setSavedMsg("Saved Creator Studio readiness & Day-0 paperwork status.");
    setErrorMsg(null);
  }, []);
  const saveMutation = useCreatorStudioSave(healthHistory, f, onSaved, setErrorMsg);
  const onSaveReadiness = useCallback(() => {
    saveMutation.mutate();
  }, [saveMutation]);
  return {
    ...f,
    readiness,
    savedMsg,
    errorMsg,
    isPending: saveMutation.isPending,
    onSaveReadiness,
  };
}
