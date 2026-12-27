import { useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluateProfileMatch } from "@x-guru/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type AccountProfileDto,
  type IntroVersionDto,
  type VaultLabPostDto,
  type ProfileAuditResponseDto,
  patchProfile,
  queryKeys,
  runProfileAudit,
  useCheckedToggle,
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
  const onFaceToggle = useCheckedToggle(setFaceBigger, onClearServerResult);
  const onBioBenefitToggle = useCheckedToggle(setReaderBenefit, onClearServerResult);
  const onPinnedToggle = useCheckedToggle(setPinnedFourLines, onClearServerResult);
  const onTopFiveToggle = useCheckedToggle(setTopFiveMatch, onClearServerResult);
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
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    return () => {
      if (previewUrlRef.current !== null && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);
  const onFilesChange = useCallback(
    (files: readonly File[]) => {
      const file = files[0];
      if (file === undefined) return;
      if (previewUrlRef.current !== null && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      const nextUrl = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null;
      previewUrlRef.current = nextUrl;
      setAvatarPreviewUrl(nextUrl);
      setSelectedFileName(file.name);
      setAvatarPath(file.name);
      setFaceBigger(true);
    },
    [setFaceBigger],
  );
  return {
    bio,
    setBio,
    avatarPath,
    setAvatarPath,
    selectedFileName,
    avatarPreviewUrl,
    onFilesChange,
  };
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

function resolvePinnedPostText(
  profile: AccountProfileDto,
  pinnedIntro: IntroVersionDto | null,
  recentPosts: readonly VaultLabPostDto[],
): string | null {
  if (pinnedIntro !== null) {
    return [
      pinnedIntro.line1Number,
      pinnedIntro.line2Role,
      pinnedIntro.line3Splinter,
      pinnedIntro.line4Who,
    ].join("\n");
  }
  if (profile.pinnedPostId !== null) {
    return recentPosts.find((p) => p.id === profile.pinnedPostId)?.body ?? null;
  }
  return null;
}

function useProfileAuditInput(
  profile: AccountProfileDto,
  pinnedIntro: IntroVersionDto | null,
  recentPosts: readonly VaultLabPostDto[],
  flags: ReturnType<typeof useProfileCheckFlags>,
  bio: string,
) {
  const pinnedPostText = useMemo(
    () => resolvePinnedPostText(profile, pinnedIntro, recentPosts) ?? undefined,
    [pinnedIntro, profile, recentPosts],
  );
  return useMemo(
    () => ({
      faceBiggerThanBackground: flags.faceBigger,
      readerBenefitBio: flags.readerBenefit,
      pinnedFourLines: flags.pinnedFourLines,
      topFivePostsMatch: flags.topFiveMatch,
      bioText: bio,
      pinnedPostText,
      followingCount: profile.followingCount,
    }),
    [bio, flags, pinnedPostText, profile.followingCount],
  );
}

export function useVaultProfileState(
  profile: AccountProfileDto,
  pinnedIntro: IntroVersionDto | null,
  recentPosts: readonly VaultLabPostDto[],
) {
  const [serverResult, setServerResult] = useState<ProfileAuditResponseDto | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearServer = useCallback(() => {
    setServerResult(null);
  }, []);
  const flags = useProfileCheckFlags(profile, pinnedIntro, recentPosts.length, clearServer);
  const media = useProfileBioAndAvatar(profile, flags.setFaceBigger);
  const auditInput = useProfileAuditInput(profile, pinnedIntro, recentPosts, flags, media.bio);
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
    (v: string) => {
      media.setBio(v);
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
