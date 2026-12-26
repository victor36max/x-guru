import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type ShadowbanTriggerId,
  evaluateFiveNumberHealth,
  evaluateShadowbanAudit,
} from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  type AccountProfileDto,
  type HealthHistoryResponseDto,
  queryKeys,
  saveHealthAudit,
} from "../../lib";

function useFiveNumberFields(latest: HealthHistoryResponseDto["latest"]) {
  const [hasLabels, setHasLabels] = useState(latest?.hasLabelsOrNotices ?? false);
  const [medianViews, setMedianViews] = useState(() =>
    String(Math.round(latest?.medianViewsPerPost ?? 180)),
  );
  const [engagementPct, setEngagementPct] = useState(() =>
    String(latest?.engagementRatePct ?? 0.6),
  );
  const [nonFollowerReplies, setNonFollowerReplies] = useState(
    latest?.nonFollowerRepliesPresent ?? true,
  );
  const [profileVisits, setProfileVisits] = useState(() =>
    String(latest?.profileVisitsWeekly ?? 40),
  );
  const [visitsGrowing, setVisitsGrowing] = useState(latest?.profileVisitsGrowing ?? true);
  const [newFollowers, setNewFollowers] = useState(() => String(latest?.newFollowersWeekly ?? 8));
  const [followersRising, setFollowersRising] = useState(latest?.followersRisingWeekly ?? true);
  const onLabelsToggle = useCallback((c: CheckedState) => {
    setHasLabels(c === true);
  }, []);
  const onNonFolToggle = useCallback((c: CheckedState) => {
    setNonFollowerReplies(c === true);
  }, []);
  const onVisitsGrowToggle = useCallback((c: CheckedState) => {
    setVisitsGrowing(c === true);
  }, []);
  const onFolRiseToggle = useCallback((c: CheckedState) => {
    setFollowersRising(c === true);
  }, []);
  return {
    hasLabels,
    medianViews,
    setMedianViews,
    engagementPct,
    setEngagementPct,
    nonFollowerReplies,
    profileVisits,
    setProfileVisits,
    visitsGrowing,
    newFollowers,
    setNewFollowers,
    followersRising,
    onLabelsToggle,
    onNonFolToggle,
    onVisitsGrowToggle,
    onFolRiseToggle,
  };
}

function useShadowbanVisibilityFields(
  s: NonNullable<HealthHistoryResponseDto["latest"]>["shadowbanStepsJson"],
) {
  const [searchLatestVisible, setSearchLatestVisible] = useState(s?.searchLatestVisible ?? true);
  const [suggestionVisible, setSuggestionVisible] = useState(s?.suggestionVisible ?? true);
  const [replyVisibilityOk, setReplyVisibilityOk] = useState(s?.replyVisibilityOk ?? true);
  const [nonFollowerImpressionsHealthy, setNonFollowerImpressionsHealthy] = useState(
    s?.nonFollowerImpressionsHealthy ?? true,
  );
  const onSearchToggle = useCallback((c: CheckedState) => {
    setSearchLatestVisible(c === true);
  }, []);
  const onSuggestionToggle = useCallback((c: CheckedState) => {
    setSuggestionVisible(c === true);
  }, []);
  const onReplyVisToggle = useCallback((c: CheckedState) => {
    setReplyVisibilityOk(c === true);
  }, []);
  const onAnalyticsSplitToggle = useCallback((c: CheckedState) => {
    setNonFollowerImpressionsHealthy(c === true);
  }, []);
  return {
    searchLatestVisible,
    suggestionVisible,
    replyVisibilityOk,
    nonFollowerImpressionsHealthy,
    onSearchToggle,
    onSuggestionToggle,
    onReplyVisToggle,
    onAnalyticsSplitToggle,
  };
}

function useShadowbanFields(latest: HealthHistoryResponseDto["latest"]) {
  const s = latest?.shadowbanStepsJson;
  const [postLabelsClean, setPostLabelsClean] = useState(s?.postLabelsClean ?? true);
  const [loginNoticesClean, setLoginNoticesClean] = useState(s?.loginNoticesClean ?? true);
  const [verificationOffered, setVerificationOffered] = useState(false);
  const [activeTriggers, setActiveTriggers] = useState<readonly ShadowbanTriggerId[]>([]);
  const vis = useShadowbanVisibilityFields(s);
  const onToggleTrigger = useCallback((id: ShadowbanTriggerId, active: boolean) => {
    setActiveTriggers((prev) =>
      active ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    );
  }, []);
  const onPostLabelsToggle = useCallback((c: CheckedState) => {
    setPostLabelsClean(c === true);
  }, []);
  const onLoginNoticesToggle = useCallback((c: CheckedState) => {
    setLoginNoticesClean(c === true);
  }, []);
  const onVerifyOfferedToggle = useCallback((c: CheckedState) => {
    setVerificationOffered(c === true);
  }, []);
  return {
    postLabelsClean,
    loginNoticesClean,
    verificationOffered,
    activeTriggers,
    ...vis,
    onToggleTrigger,
    onPostLabelsToggle,
    onLoginNoticesToggle,
    onVerifyOfferedToggle,
  };
}

function computeLiveHealth(profile: AccountProfileDto, fn: ReturnType<typeof useFiveNumberFields>) {
  const median = Math.max(0, Number(fn.medianViews) || 0);
  const erPct = Math.max(0, Number(fn.engagementPct) || 0);
  const visits = Math.max(0, Number(fn.profileVisits) || 0);
  const followers = Math.max(0, Number(fn.newFollowers) || 0);
  return {
    median,
    erPct,
    visits,
    followers,
    report: evaluateFiveNumberHealth({
      planTier: profile.planTier,
      hasPostLabels: fn.hasLabels,
      hasAccountNotices: fn.hasLabels,
      medianViewsPerPost: median,
      engagementRate: erPct / 100,
      receivingNonFollowerReplies: fn.nonFollowerReplies,
      currentWeekProfileVisits: visits,
      previousWeekProfileVisits: fn.visitsGrowing ? Math.max(0, visits - 1) : visits,
      currentWeekNewFollowers: followers,
      previousWeekNewFollowers: fn.followersRising ? Math.max(0, followers - 1) : followers,
    }),
  };
}

function useSaveHealthMutation(
  fn: ReturnType<typeof useFiveNumberFields>,
  sb: ReturnType<typeof useShadowbanFields>,
  parsed: {
    readonly median: number;
    readonly erPct: number;
    readonly visits: number;
    readonly followers: number;
  },
  onSaved: (msg: string) => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      saveHealthAudit({
        hasLabelsOrNotices: fn.hasLabels,
        medianViewsPerPost: parsed.median,
        engagementRatePct: parsed.erPct,
        nonFollowerRepliesPresent: fn.nonFollowerReplies,
        profileVisitsWeekly: parsed.visits,
        profileVisitsGrowing: fn.visitsGrowing,
        newFollowersWeekly: parsed.followers,
        followersRisingWeekly: fn.followersRising,
        postLabelsClean: sb.postLabelsClean,
        loginNoticesClean: sb.loginNoticesClean,
        searchLatestVisible: sb.searchLatestVisible,
        suggestionVisible: sb.suggestionVisible,
        replyVisibilityOk: sb.replyVisibilityOk,
        nonFollowerImpressionsHealthy: sb.nonFollowerImpressionsHealthy,
        flaggedTriggers: sb.activeTriggers,
      }),
    onSuccess: (res) => {
      onSaved(`Saved weekly health audit (first failing step: ${res.audit.firstFailingStep}).`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.healthHistory });
    },
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not save health audit.");
    },
  });
}

export function useLabHealthController(
  profile: AccountProfileDto,
  healthHistory: HealthHistoryResponseDto,
) {
  const fn = useFiveNumberFields(healthHistory.latest);
  const sb = useShadowbanFields(healthHistory.latest);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const computed = useMemo(() => computeLiveHealth(profile, fn), [fn, profile]);
  const liveShadowban = useMemo(
    () =>
      evaluateShadowbanAudit({
        postLabelsFound: !sb.postLabelsClean,
        loginNoticeFound: !sb.loginNoticesClean,
        verificationOfferedAtLogin: sb.verificationOffered,
        visibleInNonFollowerSearch: sb.searchLatestVisible,
        visibleInSearchSuggestions: sb.suggestionVisible,
        repliesVisibleNormally: sb.replyVisibilityOk,
        baselineNonFollowerImpressions: 1000,
        currentNonFollowerImpressions: sb.nonFollowerImpressionsHealthy ? 1000 : 120,
        baselineFollowerImpressions: 200,
        currentFollowerImpressions: 200,
        activeTriggers: sb.activeTriggers,
      }),
    [sb],
  );
  const onSaved = useCallback((msg: string) => {
    setSavedMsg(msg);
    setErrorMsg(null);
  }, []);
  const saveMutation = useSaveHealthMutation(fn, sb, computed, onSaved, setErrorMsg);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      saveMutation.mutate();
    },
    [saveMutation],
  );
  return {
    fn,
    sb,
    liveHealth: computed.report,
    liveShadowban,
    savedMsg,
    errorMsg,
    isPending: saveMutation.isPending,
    onSubmit,
  };
}
