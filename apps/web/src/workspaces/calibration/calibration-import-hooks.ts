import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type PlanTier, calculateMedian } from "@x-guru/core";
import { useState } from "react";
import {
  type XApiCallEstimateDto,
  type XApiSyncProfileResponseDto,
  estimateXApiSync,
  queryKeys,
  splitPastedPosts,
  syncXApiProfile,
  toggleXApi,
} from "../../lib";

export interface CalibrationImportOutcome {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: number;
  readonly bio: string;
  readonly posts: readonly string[];
  readonly pinnedPostPresent: boolean;
  readonly medianViewsHint: number;
  readonly sourceMode: "xapi" | "manual" | "skip";
}

export interface CalibrationStepImportProps {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: string;
  readonly bio: string;
  readonly pastedPostsText: string;
  readonly xApiEnabled: boolean;
  readonly onHandleChange: (value: string) => void;
  readonly onPlanTierChange: (value: PlanTier) => void;
  readonly onFollowerCountChange: (value: string) => void;
  readonly onBioChange: (value: string) => void;
  readonly onPastedPostsChange: (value: string) => void;
  readonly onCompleteStep: (outcome: CalibrationImportOutcome) => void;
}

export function buildManualOutcome(
  props: CalibrationStepImportProps,
  includePasted: boolean,
): CalibrationImportOutcome {
  const posts = includePasted ? splitPastedPosts(props.pastedPostsText) : [];
  return {
    handle: props.handle.trim().replace(/^@+/u, ""),
    planTier: props.planTier,
    followerCount: Math.max(0, Math.floor(Number(props.followerCount) || 0)),
    bio: props.bio.trim(),
    posts,
    pinnedPostPresent: false,
    medianViewsHint: 0,
    sourceMode: posts.length === 0 ? "skip" : "manual",
  };
}

function mapSyncOutcome(
  result: XApiSyncProfileResponseDto,
  planTier: PlanTier,
): CalibrationImportOutcome | null {
  if (!result.ok || result.data === undefined) {
    return null;
  }
  const syncedProfile = result.data.profile;
  const syncedPosts = result.data.importedPosts.posts;
  const bodies = syncedPosts.map((post) => post.body);
  return {
    handle: syncedProfile.username,
    planTier,
    followerCount: syncedProfile.followersCount,
    bio: syncedProfile.description,
    posts: bodies,
    pinnedPostPresent: syncedProfile.pinnedTweetId !== null,
    medianViewsHint: calculateMedian(syncedPosts.map((post) => post.views)),
    sourceMode: "xapi",
  };
}

interface ScopedEstimate {
  readonly handle: string;
  readonly estimate: XApiCallEstimateDto;
}

function useToggleAndEstimate(
  setEstimateState: (v: ScopedEstimate | null) => void,
  setImportNotice: (v: string | null) => void,
  setImportError: (v: string | null) => void,
) {
  const queryClient = useQueryClient();
  const enableMutation = useMutation({
    mutationFn: () => toggleXApi(true),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.xapiStatus, data.status);
      setImportError(null);
      setImportNotice(
        "X API Manual Sync enabled. Preview the exact 2-call estimate before importing.",
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setImportError(err instanceof Error ? err.message : "Could not enable X API.");
    },
  });
  const estimateMutation = useMutation({
    mutationFn: (cleanHandle: string) => estimateXApiSync(cleanHandle, 10),
    onSuccess: (result, cleanHandle) => {
      setEstimateState({ handle: cleanHandle, estimate: result });
      setImportError(result.blockedReason);
      setImportNotice(null);
    },
    onError: (err) => {
      setEstimateState(null);
      setImportError(err instanceof Error ? err.message : "Could not preview X API call cost.");
    },
  });
  return { enableMutation, estimateMutation };
}

export function useImportMutations(props: CalibrationStepImportProps) {
  const queryClient = useQueryClient();
  const [estimateState, setEstimateState] = useState<ScopedEstimate | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const { enableMutation, estimateMutation } = useToggleAndEstimate(
    setEstimateState,
    setImportNotice,
    setImportError,
  );
  const currentHandle = props.handle.trim().replace(/^@+/u, "");
  const estimate =
    estimateState !== null && estimateState.handle === currentHandle
      ? estimateState.estimate
      : null;

  const syncMutation = useMutation({
    mutationFn: (cleanHandle: string) => syncXApiProfile(cleanHandle, 10, false),
    onSuccess: (result) => {
      const outcome = mapSyncOutcome(result, props.planTier);
      if (outcome === null) {
        setImportError(result.error ?? "X API import could not complete.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
      props.onHandleChange(outcome.handle);
      props.onFollowerCountChange(String(outcome.followerCount));
      props.onBioChange(outcome.bio);
      props.onPastedPostsChange(outcome.posts.join("\n\n"));
      setImportError(null);
      setImportNotice(
        `Imported @${outcome.handle} and ${String(outcome.posts.length)} posts via X API.`,
      );
      props.onCompleteStep(outcome);
    },
    onError: (err) => {
      setImportError(err instanceof Error ? err.message : "X API sync failed.");
    },
  });
  return {
    estimate,
    importNotice,
    importError,
    setImportError,
    enableMutation,
    estimateMutation,
    syncMutation,
  };
}
