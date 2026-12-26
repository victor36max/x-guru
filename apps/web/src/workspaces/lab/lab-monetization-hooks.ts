import { useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluateCreatorStudioReadiness } from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import {
  type AccountProfileDto,
  type HealthHistoryResponseDto,
  queryKeys,
  saveHealthAudit,
  useCheckedToggle,
} from "../../lib";

function parseDateToMs(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  const parsed = Date.parse(`${trimmed}T00:00:00.000Z`);
  return Number.isNaN(parsed) ? undefined : parsed;
}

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
    mutationFn: () => {
      const latest = healthHistory.latest;
      const latestSb = latest?.shadowbanStepsJson;
      return saveHealthAudit({
        hasLabelsOrNotices: latest?.hasLabelsOrNotices ?? false,
        medianViewsPerPost: latest?.medianViewsPerPost ?? 0,
        engagementRatePct: latest?.engagementRatePct ?? 0,
        nonFollowerRepliesPresent: latest?.nonFollowerRepliesPresent ?? true,
        profileVisitsWeekly: latest?.profileVisitsWeekly ?? 0,
        profileVisitsGrowing: latest?.profileVisitsGrowing ?? false,
        newFollowersWeekly: latest?.newFollowersWeekly ?? 0,
        followersRisingWeekly: latest?.followersRisingWeekly ?? false,
        postLabelsClean: latestSb?.postLabelsClean ?? true,
        loginNoticesClean: latestSb?.loginNoticesClean ?? true,
        searchLatestVisible: latestSb?.searchLatestVisible ?? true,
        suggestionVisible: latestSb?.suggestionVisible ?? true,
        replyVisibilityOk: latestSb?.replyVisibilityOk ?? true,
        nonFollowerImpressionsHealthy: latestSb?.nonFollowerImpressionsHealthy ?? true,
        flaggedTriggers: latestSb?.flaggedTriggers ?? [],
        verifiedHomeImpressions90d: payload.parsedImpressions,
        ageAndCountryEligible: payload.ageCountryOk,
        identityVerified: payload.identityVerified,
        payoutAccountConnected: payload.payoutConnected,
      });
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
  const [originalPostsOnly, setOriginalPostsOnly] = useState(true);
  const [identityVerified, setIdentityVerified] = useState(latestCs?.identityVerified ?? false);
  const [payoutConnected, setPayoutConnected] = useState(latestCs?.payoutAccountConnected ?? false);
  const [lastRejectionDate, setLastRejectionDate] = useState(
    () => latestCs?.rejectedAt?.slice(0, 10) ?? "",
  );
  const [appealUsed, setAppealUsed] = useState(latestCs?.appealSubmittedAt !== undefined);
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
    onIdentityToggle,
    onPayoutToggle,
    onAgeCountryToggle,
    onOriginalPostsToggle,
    onAppealUsedToggle,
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
