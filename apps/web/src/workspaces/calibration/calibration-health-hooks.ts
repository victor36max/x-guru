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

function useHealthNumericFields(initialMedianViews: number, onHealthInputChange: () => void) {
  const [medianViews, setMedianViewsState] = useState(String(initialMedianViews));
  const [engagementRatePct, setEngagementRatePctState] = useState("0.5");
  const [profileVisitsWeekly, setProfileVisitsWeeklyState] = useState("20");
  const [newFollowersWeekly, setNewFollowersWeeklyState] = useState("2");

  const setMedianViews = useCallback(
    (v: string) => {
      setMedianViewsState(v);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const setEngagementRatePct = useCallback(
    (v: string) => {
      setEngagementRatePctState(v);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const setProfileVisitsWeekly = useCallback(
    (v: string) => {
      setProfileVisitsWeeklyState(v);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const setNewFollowersWeekly = useCallback(
    (v: string) => {
      setNewFollowersWeeklyState(v);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );

  return {
    medianViews,
    setMedianViews,
    engagementRatePct,
    setEngagementRatePct,
    profileVisitsWeekly,
    setProfileVisitsWeekly,
    newFollowersWeekly,
    setNewFollowersWeekly,
  };
}

function useHealthToggleFields(onHealthInputChange: () => void) {
  const [hasLabelsOrNotices, setHasLabelsOrNotices] = useState(false);
  const [nonFollowerReplies, setNonFollowerReplies] = useState(true);
  const [profileVisitsGrowing, setProfileVisitsGrowing] = useState(false);
  const [followersRising, setFollowersRising] = useState(false);

  const onLabelsToggle = useCallback(
    (c: CheckedState) => {
      setHasLabelsOrNotices(c === true);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const onNonFollowerToggle = useCallback(
    (c: CheckedState) => {
      setNonFollowerReplies(c === true);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const onVisitsGrowingToggle = useCallback(
    (c: CheckedState) => {
      setProfileVisitsGrowing(c === true);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );
  const onFollowersRisingToggle = useCallback(
    (c: CheckedState) => {
      setFollowersRising(c === true);
      onHealthInputChange();
    },
    [onHealthInputChange],
  );

  return {
    hasLabelsOrNotices,
    nonFollowerReplies,
    profileVisitsGrowing,
    followersRising,
    onLabelsToggle,
    onNonFollowerToggle,
    onVisitsGrowingToggle,
    onFollowersRisingToggle,
  };
}

export function useHealthFields(
  initialMedianViews: number,
  initialStage: AccountStage,
  onHealthInputChange: () => void,
) {
  const numeric = useHealthNumericFields(initialMedianViews, onHealthInputChange);
  const toggles = useHealthToggleFields(onHealthInputChange);
  const [selectedStage, setSelectedStage] = useState<AccountStage>(initialStage);
  const onStageSelect = useCallback((next: string | null) => {
    if (next !== null && isAccountStage(next)) {
      setSelectedStage(next);
    }
  }, []);
  return { ...numeric, ...toggles, selectedStage, onStageSelect };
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
