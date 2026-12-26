import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ACCOUNT_STAGES, type AccountStage, PLAN_TIERS, type PlanTier } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import { type AccountProfileDto, patchProfile, queryKeys } from "../../lib";
import { useSyncedDraft } from "./use-synced-draft";

const isPlanTier = (v: string): v is PlanTier => (PLAN_TIERS as readonly string[]).includes(v);
const isAccountStage = (v: string): v is AccountStage =>
  (ACCOUNT_STAGES as readonly string[]).includes(v);

export interface ProfileDraftValues {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly currentStage: AccountStage;
  readonly followerCount: string;
  readonly verifiedFollowerCount: string;
  readonly bio: string;
  readonly offlineAnchor: string;
}

function buildProfileSource(profile: AccountProfileDto): ProfileDraftValues {
  return {
    handle: profile.handle,
    planTier: profile.planTier,
    currentStage: profile.currentStage,
    followerCount: String(profile.followerCount),
    verifiedFollowerCount: String(profile.verifiedFollowerCount),
    bio: profile.bio,
    offlineAnchor: profile.offlineAnchor,
  };
}

function useProfileFieldSetters(
  updateValue: (updater: (curr: ProfileDraftValues) => ProfileDraftValues) => void,
) {
  const setHandle = useCallback(
    (handle: string) => {
      updateValue((curr) => ({ ...curr, handle }));
    },
    [updateValue],
  );
  const setFollowerCount = useCallback(
    (followerCount: string) => {
      updateValue((curr) => ({ ...curr, followerCount }));
    },
    [updateValue],
  );
  const setVerifiedFollowerCount = useCallback(
    (verifiedFollowerCount: string) => {
      updateValue((curr) => ({ ...curr, verifiedFollowerCount }));
    },
    [updateValue],
  );
  const setBio = useCallback(
    (bio: string) => {
      updateValue((curr) => ({ ...curr, bio }));
    },
    [updateValue],
  );
  const setOfflineAnchor = useCallback(
    (offlineAnchor: string) => {
      updateValue((curr) => ({ ...curr, offlineAnchor }));
    },
    [updateValue],
  );
  return { setHandle, setFollowerCount, setVerifiedFollowerCount, setBio, setOfflineAnchor };
}

export function useProfileDraft(profile: AccountProfileDto) {
  const source = useMemo(() => buildProfileSource(profile), [profile]);
  const { value, updateValue, resetDraft } = useSyncedDraft(source, profile.updatedAt);
  const setters = useProfileFieldSetters(updateValue);

  const onPlanChange = useCallback(
    (next: string | null) => {
      if (next !== null && isPlanTier(next)) {
        updateValue((curr) => ({ ...curr, planTier: next }));
      }
    },
    [updateValue],
  );
  const onStageChange = useCallback(
    (next: string | null) => {
      if (next !== null && isAccountStage(next)) {
        updateValue((curr) => ({ ...curr, currentStage: next }));
      }
    },
    [updateValue],
  );
  return { ...value, ...setters, onPlanChange, onStageChange, resetDraft };
}

export function useProfileSave(d: ReturnType<typeof useProfileDraft>) {
  const queryClient = useQueryClient();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: patchProfile,
    onSuccess: () => {
      d.resetDraft();
      setSavedNotice("Account profile and offline grounding anchor saved.");
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setSavedNotice(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save profile.");
    },
  });
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const followers = Number(d.followerCount);
      const verified = Number(d.verifiedFollowerCount);
      if (
        !Number.isFinite(followers) ||
        followers < 0 ||
        !Number.isFinite(verified) ||
        verified < 0
      ) {
        setErrorMessage("Follower counts must be non-negative numbers.");
        return;
      }
      setErrorMessage(null);
      setSavedNotice(null);
      mutation.mutate({
        handle: d.handle.trim().replace(/^@+/u, ""),
        planTier: d.planTier,
        currentStage: d.currentStage,
        followerCount: Math.floor(followers),
        verifiedFollowerCount: Math.floor(verified),
        bio: d.bio.trim(),
        offlineAnchor: d.offlineAnchor.trim(),
      });
    },
    [d, mutation],
  );
  return { savedNotice, errorMessage, isPending: mutation.isPending, onSubmit };
}
