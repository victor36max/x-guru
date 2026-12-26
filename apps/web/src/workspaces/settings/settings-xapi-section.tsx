import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  type AccountProfileDto,
  type CredentialsStatusDto,
  type XApiStatusDto,
  clearXApiCache,
  patchProfile,
  queryKeys,
  saveCredentials,
  toggleXApi,
} from "../../lib";
import { XApiBudgetCard, XApiCredentialsForm } from "./settings-xapi-cards";
import { useSyncedDraft } from "./use-synced-draft";

function useXApiControlMutations(
  onSuccess: (msg: string) => void,
  onError: (msg: string) => void,
  clearOptimistic: () => void,
  resetBudgetDraft: () => void,
) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
    void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
  };
  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => toggleXApi(enabled),
    onSuccess: (data) => {
      clearOptimistic();
      queryClient.setQueryData(queryKeys.xapiStatus, data.status);
      onSuccess(
        data.xApiEnabled ? "X API set to ON (Manual Sync only)." : "X API set to OFF (Local Mode).",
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
  return { toggleMutation, budgetMutation, cacheMutation, invalidate };
}

function buildXApiCredsPatch(bearerToken: string, oauthAccessToken: string) {
  const patch: { bearerToken?: string; oauthAccessToken?: string } = {};
  if (bearerToken.trim().length > 0) {
    patch.bearerToken = bearerToken.trim();
  }
  if (oauthAccessToken.trim().length > 0) {
    patch.oauthAccessToken = oauthAccessToken.trim();
  }
  return patch;
}

function useXApiSectionController(initialBudget: number, revision: string) {
  const [optimisticEnabled, setOptimisticEnabled] = useState<boolean | null>(null);
  const budgetDraft = useSyncedDraft(String(initialBudget), revision);
  const [bearerToken, setBearerToken] = useState("");
  const [oauthAccessToken, setOauthAccessToken] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearOptimistic = useCallback(() => {
    setOptimisticEnabled(null);
  }, []);
  const onSuccess = useCallback((msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
  }, []);
  const onError = useCallback((msg: string) => {
    setErrorMessage(msg);
    setStatusMessage(null);
  }, []);
  const ctrl = useXApiControlMutations(onSuccess, onError, clearOptimistic, budgetDraft.resetDraft);
  const credMutation = useMutation({
    mutationFn: saveCredentials,
    onSuccess: () => {
      setBearerToken("");
      setOauthAccessToken("");
      onSuccess("X API v2 credentials saved locally with 0600 permissions.");
      ctrl.invalidate();
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save credentials.");
    },
  });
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
  return { onToggle, onClearCache, onBudgetSubmit, onCredentialsSubmit };
}

export function SettingsXApiSection({ profile, credentials, xapiStatus }: SettingsXApiProps) {
  const s = useXApiSectionController(profile.dailyCreditBudget, profile.updatedAt);
  const h = useXApiSectionHandlers(s);

  return (
    <div className="space-y-5">
      <XApiBudgetCard
        budgetPending={s.ctrl.budgetMutation.isPending}
        cachePending={s.ctrl.cacheMutation.isPending}
        dailyBudget={s.dailyBudget}
        defaultBudget={profile.dailyCreditBudget}
        onBudgetChange={s.setDailyBudget}
        onBudgetSubmit={h.onBudgetSubmit}
        onClearCache={h.onClearCache}
        onToggle={h.onToggle}
        togglePending={s.ctrl.toggleMutation.isPending}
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
