import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import { BTN_DANGER_PORCELAIN, PORCELAIN_CARD, TrashIcon } from "../../components/ui";
import {
  type ProviderSummaryDto,
  deleteAiProviderCredential,
  invalidateAiProviderQueries,
  setAiProviderApiKey,
} from "../../lib";
import { ApiKeyEntryForm } from "./ai-api-keys-form";
import { getApiKeyProviders } from "./ai-provider-helpers";

function ConfiguredApiKeyRow({
  provider,
  isRemoving,
  onRemove,
}: {
  readonly provider: ProviderSummaryDto;
  readonly isRemoving: boolean;
  readonly onRemove: (providerId: string) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(provider.id);
  }, [onRemove, provider.id]);

  return (
    <li
      className="flex flex-col gap-3 border-b border-[#cbd5e1] px-5 py-3.5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
      data-testid={`apikey-row-${provider.id}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-bold text-[#0f172a]">{provider.name}</span>
          <span className="rounded-full border border-[#bfdbfe] bg-[#eff4ff] px-2 py-0.5 text-[11px] font-semibold text-[#1548cc]">
            API Key Saved
          </span>
        </div>
        <p className="tnum text-[12px] text-[#475569]">
          {provider.id} · {String(provider.modelCount)}{" "}
          {provider.modelCount === 1 ? "model" : "models"}
        </p>
      </div>
      <Button
        className={BTN_DANGER_PORCELAIN}
        data-agent-confirm={`Removes the stored API key for ${provider.name}`}
        disabled={isRemoving}
        onClick={handleRemove}
      >
        <TrashIcon className="h-3.5 w-3.5" />
        {isRemoving ? "Removing…" : `Remove ${provider.name} Key`}
      </Button>
    </li>
  );
}

function useApiKeyMutations(
  onSaved: (msg: string) => void,
  onFailed: (msg: string) => void,
  setRemovingId: (id: string | null) => void,
) {
  const queryClient = useQueryClient();
  const invalidate = useCallback(() => {
    invalidateAiProviderQueries(queryClient);
  }, [queryClient]);
  const saveMutation = useMutation({
    mutationFn: ({ providerId, key }: { readonly providerId: string; readonly key: string }) =>
      setAiProviderApiKey(providerId, key),
    onSuccess: ({ provider }) => {
      onSaved(`API key saved locally for ${provider.name}.`);
      invalidate();
    },
    onError: (err) => {
      onFailed(err instanceof Error ? err.message : "Could not save provider API key.");
    },
  });
  const removeMutation = useMutation({
    mutationFn: (providerId: string) => deleteAiProviderCredential(providerId),
    onMutate: (providerId) => {
      setRemovingId(providerId);
    },
    onSuccess: ({ providerId }) => {
      setRemovingId(null);
      onSaved(`Removed stored API key for ${providerId}.`);
      invalidate();
    },
    onError: (err) => {
      setRemovingId(null);
      onFailed(err instanceof Error ? err.message : "Could not remove API key.");
    },
  });
  return { saveMutation, removeMutation };
}

function SavedApiKeysCard({
  configuredApiKeys,
  removingId,
  onRemoveKey,
}: {
  readonly configuredApiKeys: readonly ProviderSummaryDto[];
  readonly removingId: string | null;
  readonly onRemoveKey: (providerId: string) => void;
}) {
  return (
    <div className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-3.5">
        <h4 className="text-[14px] font-bold text-[#0f172a]">
          Saved API Keys ({String(configuredApiKeys.length)})
        </h4>
      </div>
      {configuredApiKeys.length === 0 ? (
        <p className="px-5 py-4 text-[13px] text-[#475569]">
          No API keys saved in local auth.json yet.
        </p>
      ) : (
        <ul aria-label="Saved provider API keys">
          {configuredApiKeys.map((provider) => (
            <ConfiguredApiKeyRow
              key={provider.id}
              isRemoving={removingId === provider.id}
              onRemove={onRemoveKey}
              provider={provider}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function validateApiKeyDraft(
  selectedProviderId: string | null,
  apiKeyInput: string,
): string | null {
  if (selectedProviderId === null || selectedProviderId.trim().length === 0) {
    return "Choose a provider from the list first.";
  }
  if (apiKeyInput.trim().length === 0) {
    return "Enter an API key before saving.";
  }
  return null;
}

function useApiKeysTabState(apiKeyProviders: readonly ProviderSummaryDto[]) {
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(
    () => apiKeyProviders[0]?.id ?? null,
  );
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const onSaved = useCallback((msg: string) => {
    setApiKeyInput("");
    setErrorMessage(null);
    setSavedMessage(msg);
  }, []);
  const onFailed = useCallback((msg: string) => {
    setSavedMessage(null);
    setErrorMessage(msg);
  }, []);
  const { saveMutation, removeMutation } = useApiKeyMutations(onSaved, onFailed, setRemovingId);
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSavedMessage(null);
      const err = validateApiKeyDraft(selectedProviderId, apiKeyInput);
      setErrorMessage(err);
      if (err === null && selectedProviderId !== null) {
        saveMutation.mutate({ providerId: selectedProviderId, key: apiKeyInput.trim() });
      }
    },
    [apiKeyInput, saveMutation, selectedProviderId],
  );
  const handleRemoveKey = useCallback(
    (providerId: string) => {
      setErrorMessage(null);
      removeMutation.mutate(providerId);
    },
    [removeMutation],
  );
  return {
    selectedProviderId,
    setSelectedProviderId,
    apiKeyInput,
    setApiKeyInput,
    savedMessage,
    errorMessage,
    removingId,
    isSaving: saveMutation.isPending,
    handleSubmit,
    handleRemoveKey,
  };
}

export interface AiApiKeysTabProps {
  readonly providers: readonly ProviderSummaryDto[];
}

export function AiApiKeysTab({ providers }: AiApiKeysTabProps) {
  const apiKeyProviders = useMemo(() => getApiKeyProviders(providers), [providers]);
  const configuredApiKeys = useMemo(
    () => apiKeyProviders.filter((p) => p.authKind === "api_key"),
    [apiKeyProviders],
  );
  const s = useApiKeysTabState(apiKeyProviders);

  return (
    <div className="space-y-5">
      <ApiKeyEntryForm
        apiKeyInput={s.apiKeyInput}
        apiKeyProviders={apiKeyProviders}
        errorMessage={s.errorMessage}
        isSaving={s.isSaving}
        onApiKeyChange={s.setApiKeyInput}
        onSelectProvider={s.setSelectedProviderId}
        onSubmit={s.handleSubmit}
        savedMessage={s.savedMessage}
        selectedProviderId={s.selectedProviderId}
      />
      <SavedApiKeysCard
        configuredApiKeys={configuredApiKeys}
        onRemoveKey={s.handleRemoveKey}
        removingId={s.removingId}
      />
    </div>
  );
}
