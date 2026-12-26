import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ACCOUNT_STAGES, type AccountStage, type PlanTier } from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useState } from "react";
import {
  type SaveHealthAuditResponseDto,
  patchProfile,
  patchQuestDay,
  queryKeys,
  saveHealthAudit,
} from "../../lib";

const isAccountStage = (v: string): v is AccountStage =>
  (ACCOUNT_STAGES as readonly string[]).includes(v);

export interface CalibrationStepHealthProps {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: number;
  readonly bio: string;
  readonly initialMedianViews: number;
  readonly initialStage: AccountStage;
  readonly onBack: () => void;
  readonly onFinished: () => void;
}

export interface HealthFormValues {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: number;
  readonly bio: string;
  readonly selectedStage: AccountStage;
  readonly hasLabelsOrNotices: boolean;
  readonly medianViews: string;
  readonly engagementRatePct: string;
  readonly nonFollowerReplies: boolean;
  readonly profileVisitsWeekly: string;
  readonly profileVisitsGrowing: boolean;
  readonly newFollowersWeekly: string;
  readonly followersRising: boolean;
}

function buildHealthPayload(v: HealthFormValues) {
  return {
    hasLabelsOrNotices: v.hasLabelsOrNotices,
    medianViewsPerPost: Math.max(0, Number(v.medianViews) || 0),
    engagementRatePct: Math.max(0, Number(v.engagementRatePct) || 0),
    nonFollowerRepliesPresent: v.nonFollowerReplies,
    profileVisitsWeekly: Math.max(0, Math.floor(Number(v.profileVisitsWeekly) || 0)),
    profileVisitsGrowing: v.profileVisitsGrowing,
    newFollowersWeekly: Math.max(0, Math.floor(Number(v.newFollowersWeekly) || 0)),
    followersRisingWeekly: v.followersRising,
    notes: "Day-Zero Calibration baseline health check",
  };
}

function persistProfilePatch(v: HealthFormValues) {
  return patchProfile({
    handle: v.handle.trim().replace(/^@+/u, ""),
    planTier: v.planTier,
    followerCount: v.followerCount,
    bio: v.bio.trim(),
    currentStage: v.selectedStage,
  });
}

export function useHealthFields(initialMedianViews: number, initialStage: AccountStage) {
  const [hasLabelsOrNotices, setHasLabelsOrNotices] = useState(false);
  const [medianViews, setMedianViews] = useState(String(initialMedianViews));
  const [engagementRatePct, setEngagementRatePct] = useState("0.5");
  const [nonFollowerReplies, setNonFollowerReplies] = useState(true);
  const [profileVisitsWeekly, setProfileVisitsWeekly] = useState("20");
  const [profileVisitsGrowing, setProfileVisitsGrowing] = useState(false);
  const [newFollowersWeekly, setNewFollowersWeekly] = useState("2");
  const [followersRising, setFollowersRising] = useState(false);
  const [selectedStage, setSelectedStage] = useState<AccountStage>(initialStage);

  const onLabelsToggle = useCallback((c: CheckedState) => {
    setHasLabelsOrNotices(c === true);
  }, []);
  const onNonFollowerToggle = useCallback((c: CheckedState) => {
    setNonFollowerReplies(c === true);
  }, []);
  const onVisitsGrowingToggle = useCallback((c: CheckedState) => {
    setProfileVisitsGrowing(c === true);
  }, []);
  const onFollowersRisingToggle = useCallback((c: CheckedState) => {
    setFollowersRising(c === true);
  }, []);
  const onStageSelect = useCallback((next: string | null) => {
    if (next !== null && isAccountStage(next)) {
      setSelectedStage(next);
    }
  }, []);

  return {
    hasLabelsOrNotices,
    medianViews,
    setMedianViews,
    engagementRatePct,
    setEngagementRatePct,
    nonFollowerReplies,
    profileVisitsWeekly,
    setProfileVisitsWeekly,
    profileVisitsGrowing,
    newFollowersWeekly,
    setNewFollowersWeekly,
    followersRising,
    selectedStage,
    onLabelsToggle,
    onNonFollowerToggle,
    onVisitsGrowingToggle,
    onFollowersRisingToggle,
    onStageSelect,
  };
}

export function useHealthMutations(
  values: HealthFormValues,
  hasResult: boolean,
  onResult: (res: SaveHealthAuditResponseDto) => void,
  onError: (msg: string) => void,
  onFinished: () => void,
) {
  const queryClient = useQueryClient();
  const evalMutation = useMutation({
    mutationFn: async () => {
      await persistProfilePatch(values);
      return saveHealthAudit(buildHealthPayload(values));
    },
    onSuccess: (res) => {
      onResult(res);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.healthHistory });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not evaluate 5-Number Health.");
    },
  });
  const finishMutation = useMutation({
    mutationFn: async () => {
      await persistProfilePatch(values);
      if (!hasResult) {
        await saveHealthAudit(buildHealthPayload(values));
      }
      await patchQuestDay(1, { status: "in_progress", notes: "Day-Zero Calibration completed." });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.healthHistory });
      onFinished();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not complete Day-Zero Calibration.");
    },
  });
  return { evalMutation, finishMutation };
}
