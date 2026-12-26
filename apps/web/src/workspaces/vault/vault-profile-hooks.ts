import { useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluateProfileMatch } from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { type ChangeEvent, useCallback, useMemo, useState } from "react";
import {
  type AccountProfileDto,
  type IntroVersionDto,
  type PostDto,
  type ProfileAuditResponseDto,
  patchProfile,
  queryKeys,
  runProfileAudit,
} from "../../lib";

function useProfileCheckFlags(
  profile: AccountProfileDto,
  pinnedIntro: IntroVersionDto | null,
  recentPostsCount: number,
  onClearServerResult: () => void,
) {
  const [faceBigger, setFaceBigger] = useState(profile.avatarPath !== null);
  const [readerBenefit, setReaderBenefit] = useState(profile.bio.trim().length > 0);
  const [pinnedFourLines, setPinnedFourLines] = useState(
    pinnedIntro !== null || profile.pinnedPostId !== null,
  );
  const [topFiveMatch, setTopFiveMatch] = useState(recentPostsCount > 0);
  const makeToggle = useCallback(
    (setter: (v: boolean) => void) => (c: CheckedState) => {
      setter(c === true);
      onClearServerResult();
    },
    [onClearServerResult],
  );
  const onFaceToggle = useMemo(() => makeToggle(setFaceBigger), [makeToggle]);
  const onBioBenefitToggle = useMemo(() => makeToggle(setReaderBenefit), [makeToggle]);
  const onPinnedToggle = useMemo(() => makeToggle(setPinnedFourLines), [makeToggle]);
  const onTopFiveToggle = useMemo(() => makeToggle(setTopFiveMatch), [makeToggle]);
  return {
    faceBigger,
    setFaceBigger,
    readerBenefit,
    pinnedFourLines,
    topFiveMatch,
    onFaceToggle,
    onBioBenefitToggle,
    onPinnedToggle,
    onTopFiveToggle,
  };
}

function useProfileMutations(
  onScanned: (res: ProfileAuditResponseDto) => void,
  onSaved: () => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const scanMutation = useMutation({
    mutationFn: runProfileAudit,
    onSuccess: onScanned,
    onError: (err) => {
      onErr(err instanceof Error ? err.message : "Could not run profile scan.");
    },
  });
  const saveBioMutation = useMutation({
    mutationFn: (payload: { readonly bio: string; readonly avatarPath: string | null }) =>
      patchProfile(payload),
    onSuccess: () => {
      onSaved();
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
    onError: (err) => {
      onErr(err instanceof Error ? err.message : "Could not save profile.");
    },
  });
  return { scanMutation, saveBioMutation };
}

function useProfileBioAndAvatar(profile: AccountProfileDto, setFaceBigger: (v: boolean) => void) {
  const [bio, setBio] = useState(profile.bio);
  const [avatarPath, setAvatarPath] = useState(profile.avatarPath ?? "");
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const onFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file === undefined) return;
      setAvatarPath(file.name);
      setFaceBigger(true);
      if (typeof URL.createObjectURL === "function") setAvatarPreviewUrl(URL.createObjectURL(file));
    },
    [setFaceBigger],
  );
  return { bio, setBio, avatarPath, setAvatarPath, avatarPreviewUrl, onFileChange };
}

function useProfileScanActions(
  auditInput: Parameters<typeof runProfileAudit>[0],
  media: ReturnType<typeof useProfileBioAndAvatar>,
  onScanned: (res: ProfileAuditResponseDto) => void,
  onSaved: () => void,
  onErr: (msg: string) => void,
) {
  const { scanMutation, saveBioMutation } = useProfileMutations(onScanned, onSaved, onErr);
  const onRunScan = useCallback(() => {
    scanMutation.mutate(auditInput);
  }, [auditInput, scanMutation]);
  const onSaveBio = useCallback(() => {
    saveBioMutation.mutate({
      bio: media.bio.trim(),
      avatarPath: media.avatarPath.trim().length > 0 ? media.avatarPath.trim() : null,
    });
  }, [media.avatarPath, media.bio, saveBioMutation]);
  return {
    isScanning: scanMutation.isPending,
    isSaving: saveBioMutation.isPending,
    onRunScan,
    onSaveBio,
  };
}

export function useVaultProfileState(
  profile: AccountProfileDto,
  pinnedIntro: IntroVersionDto | null,
  recentPosts: readonly PostDto[],
) {
  const [serverResult, setServerResult] = useState<ProfileAuditResponseDto | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearServer = useCallback(() => {
    setServerResult(null);
  }, []);
  const flags = useProfileCheckFlags(profile, pinnedIntro, recentPosts.length, clearServer);
  const media = useProfileBioAndAvatar(profile, flags.setFaceBigger);
  const auditInput = useMemo(
    () => ({
      faceBiggerThanBackground: flags.faceBigger,
      readerBenefitBio: flags.readerBenefit,
      pinnedFourLines: flags.pinnedFourLines,
      topFivePostsMatch: flags.topFiveMatch,
      bioText: media.bio,
    }),
    [flags.faceBigger, flags.pinnedFourLines, flags.readerBenefit, flags.topFiveMatch, media.bio],
  );
  const onScanned = useCallback((res: ProfileAuditResponseDto) => {
    setServerResult(res);
    setErrorMessage(null);
    setSavedMessage(`Scanner verified: ${String(res.score)} / ${String(res.total)} checks pass.`);
  }, []);
  const onSaved = useCallback(() => {
    setSavedMessage("Saved updated bio & avatar reference to local profile.");
    setErrorMessage(null);
  }, []);
  const actions = useProfileScanActions(auditInput, media, onScanned, onSaved, setErrorMessage);
  const onBioChange = useCallback(
    (value: string) => {
      media.setBio(value);
      clearServer();
    },
    [clearServer, media],
  );
  return {
    ...media,
    ...flags,
    ...actions,
    result: serverResult ?? evaluateProfileMatch(auditInput),
    savedMessage,
    errorMessage,
    onBioChange,
  };
}
