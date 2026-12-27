import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useState } from "react";
import { formatSyncFailureMessage } from "../../components/onboarding-gate-helpers";
import {
  type AccountProfileDto,
  type CredentialsStatusDto,
  type XApiStatusDto,
  clearXApiCache,
  patchProfile,
  queryKeys,
  saveCredentials,
  syncXApiProfile,
  toggleXApi,
} from "../../lib";
import { XApiBudgetCard, XApiCredentialsForm } from "./settings-xapi-cards";
import { useSyncedDraft } from "./use-synced-draft";

function useInvalidateXApiQueries() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
    void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
    void queryClient.invalidateQueries({ queryKey: queryKeys.postsPublished });
  }, [queryClient]);
}

function useXApiSyncMutation(
  handle: string,
  onSuccess: (msg: string) => void,
  onError: (msg: string) => void,
  invalidate: () => void,
) {
  return useMutation({
    mutationFn: async () => {
      const cleanHandle = handle.trim().replace(/^@+/u, "");
      if (cleanHandle.length === 0) {
        throw new Error("Save your X @handle in Account & Anchor before syncing.");
      }
      const res = await syncXApiProfile(cleanHandle, 20, false, true);
      if (!res.ok || res.data === undefined) throw new Error(formatSyncFailureMessage(res));
      return res.data;
    },
    onSuccess: (data) => {
      onSuccess(
        `Synced @${data.profile.username} (${data.profile.followersCount.toLocaleString()} followers, ${String(data.importedPosts.posts.length)} posts).`,
      );
      invalidate();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not sync X profile right now.");
    },
  });
}

function useXApiControlMutations(
  handle: string,
  onSuccess: (msg: string) => void,
  onError: (msg: string) => void,
  clearOptimistic: () => void,
  resetBudgetDraft: () => void,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateXApiQueries();
  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => toggleXApi(enabled),
    onSuccess: (data) => {
      clearOptimistic();
      queryClient.setQueryData(queryKeys.xapiStatus, data.status);
      onSuccess(
        data.xApiEnabled
          ? "X API set to ON (Manual Sync only, zero polling)."
          : "X API paused (Local Mode).",
      );
      invalidate();
    },
    onError: (err) => {
      clearOptimistic();
      onError(err instanceof Error ? err.message : "Could not update X API toggle.");
    },
  });
  const budgetMutation = useMutation({
    mutationFn: (budget: number) => patchProfile({ dailyCreditBudget: budget }),
    onSuccess: () => {
      resetBudgetDraft();
      onSuccess("Daily X API credit budget updated.");
      invalidate();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save daily credit budget.");
    },
  });
  const cacheMutation = useMutation({
    mutationFn: () => clearXApiCache("all"),
    onSuccess: (res) => {
      onSuccess(`Cleared ${String(res.removed)} cached X API entries.`);
      invalidate();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not clear X API cache.");
    },
  });
  const syncMutation = useXApiSyncMutation(handle, onSuccess, onError, invalidate);
  return { toggleMutation, budgetMutation, cacheMutation, syncMutation, invalidate };
}

function buildXApiCredsPatch(bearerToken: string, oauthAccessToken: string) {
  const patch: { bearerToken?: string; oauthAccessToken?: string } = {};
  if (bearerToken.trim().length > 0) patch.bearerToken = bearerToken.trim();
  if (oauthAccessToken.trim().length > 0) patch.oauthAccessToken = oauthAccessToken.trim();
  return patch;
}

function useXApiCredMutation(
  onSuccess: (msg: string) => void,
  onError: (msg: string) => void,
  invalidate: () => void,
  clearTokens: () => void,
) {
  return useMutation({
    mutationFn: saveCredentials,
    onSuccess: () => {
      clearTokens();
      onSuccess("X API v2 credentials saved locally with 0600 permissions.");
      invalidate();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save credentials.");
    },
  });
}

function useXApiSectionController(handle: string, initialBudget: number, revision: string) {
  const [optimisticEnabled, setOptimisticEnabled] = useState<boolean | null>(null);
  const budgetDraft = useSyncedDraft(String(initialBudget), revision);
  const [bearerToken, setBearerToken] = useState("");
  const [oauthAccessToken, setOauthAccessToken] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearOptimistic = useCallback(() => {
    setOptimisticEnabled(null);
  }, []);
  const clearTokens = useCallback(() => {
    setBearerToken("");
    setOauthAccessToken("");
  }, []);
  const onSuccess = useCallback((msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
  }, []);
  const onError = useCallback((msg: string) => {
    setErrorMessage(msg);
    setStatusMessage(null);
  }, []);
  const ctrl = useXApiControlMutations(
    handle,
    onSuccess,
    onError,
    clearOptimistic,
    budgetDraft.resetDraft,
  );
  const credMutation = useXApiCredMutation(onSuccess, onError, ctrl.invalidate, clearTokens);
  return {
    optimisticEnabled,
    setOptimisticEnabled,
    dailyBudget: budgetDraft.value,
    setDailyBudget: budgetDraft.setValue,
    bearerToken,
    setBearerToken,
    oauthAccessToken,
    setOauthAccessToken,
    statusMessage,
    errorMessage,
    onError,
    ctrl,
    credMutation,
  };
}

interface SettingsXApiProps {
  readonly profile: AccountProfileDto;
  readonly credentials: CredentialsStatusDto;
  readonly xapiStatus: XApiStatusDto | undefined;
  readonly lastXSyncAt?: string | null;
}

function useXApiSectionHandlers(s: ReturnType<typeof useXApiSectionController>) {
  const onToggle = useCallback(
    (checked: boolean) => {
      s.setOptimisticEnabled(checked);
      s.ctrl.toggleMutation.mutate(checked);
    },
    [s],
  );
  const onClearCache = useCallback(() => {
    s.ctrl.cacheMutation.mutate();
  }, [s.ctrl.cacheMutation]);
  const onSyncNow = useCallback(() => {
    s.ctrl.syncMutation.mutate();
  }, [s.ctrl.syncMutation]);
  const onBudgetSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const parsed = Number(s.dailyBudget);
      if (!Number.isInteger(parsed) || parsed < 0) {
        s.onError("Daily credit budget must be a non-negative integer.");
        return;
      }
      s.ctrl.budgetMutation.mutate(parsed);
    },
    [s],
  );
  const onCredentialsSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const patch = buildXApiCredsPatch(s.bearerToken, s.oauthAccessToken);
      if (patch.bearerToken === undefined && patch.oauthAccessToken === undefined) {
        s.onError("Enter a Bearer Token or OAuth User Token to update.");
        return;
      }
      s.credMutation.mutate({ xapi: patch });
    },
    [s],
  );
  return { onToggle, onClearCache, onSyncNow, onBudgetSubmit, onCredentialsSubmit };
}

export function SettingsXApiSection({
  profile,
  credentials,
  xapiStatus,
  lastXSyncAt,
}: SettingsXApiProps) {
  const s = useXApiSectionController(profile.handle, profile.dailyCreditBudget, profile.updatedAt);
  const h = useXApiSectionHandlers(s);
  const xApiConfigured =
    xapiStatus?.xApiConfigured ?? (credentials.hasXApiBearerToken || credentials.hasXApiUserToken);

  return (
    <div className="space-y-5">
      <XApiBudgetCard
        budgetPending={s.ctrl.budgetMutation.isPending}
        cachePending={s.ctrl.cacheMutation.isPending}
        dailyBudget={s.dailyBudget}
        defaultBudget={profile.dailyCreditBudget}
        handle={profile.handle}
        lastXSyncAt={lastXSyncAt ?? xapiStatus?.lastXSyncAt ?? profile.lastXSyncAt ?? null}
        onBudgetChange={s.setDailyBudget}
        onBudgetSubmit={h.onBudgetSubmit}
        onClearCache={h.onClearCache}
        onSyncNow={h.onSyncNow}
        onToggle={h.onToggle}
        syncPending={s.ctrl.syncMutation.isPending}
        togglePending={s.ctrl.toggleMutation.isPending}
        xApiConfigured={xApiConfigured}
        xApiEnabled={s.optimisticEnabled ?? xapiStatus?.xApiEnabled ?? profile.xApiEnabled}
        xapiStatus={xapiStatus}
      />
      <XApiCredentialsForm
        bearerToken={s.bearerToken}
        credentials={credentials}
        errorMessage={s.errorMessage}
        isPending={s.credMutation.isPending}
        oauthAccessToken={s.oauthAccessToken}
        onBearerChange={s.setBearerToken}
        onOauthChange={s.setOauthAccessToken}
        onSubmit={h.onCredentialsSubmit}
        statusMessage={s.statusMessage}
      />
    </div>
  );
}
