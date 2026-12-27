import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type Dispatch,
  type SetStateAction,
  type SyntheticEvent,
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  type ProviderSummaryDto,
  aiQueryKeys,
  deleteCustomAiProvider,
  fetchAiModels,
  upsertCustomAiProvider,
} from "../../lib";
import {
  type CustomProviderFormDraft,
  buildCustomProviderPayload,
  buildDraftFromExistingCustom,
  createEmptyCustomDraft,
  createLmStudioPresetDraft,
  createOllamaPresetDraft,
} from "./ai-custom-provider-helpers";
import { useCustomDraftFieldHandlers } from "./use-custom-draft-fields";

function useCustomProviderMutations(
  onSaved: (name: string) => void,
  onDeleted: (providerId: string) => void,
  onFailed: (msg: string) => void,
  setDeletingId: (id: string | null) => void,
) {
  const queryClient = useQueryClient();
  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: aiQueryKeys.providers });
    void queryClient.invalidateQueries({ queryKey: aiQueryKeys.models });
  }, [queryClient]);
  const saveMutation = useMutation({
    mutationFn: (built: ReturnType<typeof buildCustomProviderPayload>) =>
      upsertCustomAiProvider(built.providerId, built.payload),
    onSuccess: ({ provider }) => {
      onSaved(provider.name);
      invalidate();
    },
    onError: (err) => {
      onFailed(err instanceof Error ? err.message : "Could not save custom provider.");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (providerId: string) => deleteCustomAiProvider(providerId),
    onMutate: (providerId) => {
      setDeletingId(providerId);
    },
    onSuccess: ({ providerId }) => {
      setDeletingId(null);
      onDeleted(providerId);
      invalidate();
    },
    onError: (err) => {
      setDeletingId(null);
      onFailed(err instanceof Error ? err.message : "Could not delete custom provider.");
    },
  });
  return { saveMutation, deleteMutation };
}

interface CustomControllerSetters {
  readonly setDraft: Dispatch<SetStateAction<CustomProviderFormDraft>>;
  readonly setIsEditing: Dispatch<SetStateAction<boolean>>;
  readonly setSavedMessage: Dispatch<SetStateAction<string | null>>;
  readonly setErrorMessage: Dispatch<SetStateAction<string | null>>;
}

function useCustomEditLoader(s: CustomControllerSetters) {
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const onEditClick = useCallback(
    (provider: ProviderSummaryDto) => {
      setLoadingEditId(provider.id);
      s.setErrorMessage(null);
      s.setSavedMessage(null);
      void (async () => {
        try {
          const res = await fetchAiModels({ configuredOnly: false, providerId: provider.id });
          s.setDraft(buildDraftFromExistingCustom(provider, res.models));
          s.setIsEditing(true);
        } catch (err) {
          s.setErrorMessage(
            err instanceof Error ? err.message : "Could not load custom provider models.",
          );
        } finally {
          setLoadingEditId(null);
        }
      })();
    },
    [s],
  );
  return { loadingEditId, onEditClick };
}

function useCustomFormActions(
  draft: CustomProviderFormDraft,
  s: CustomControllerSetters,
  saveMutate: (built: ReturnType<typeof buildCustomProviderPayload>) => void,
) {
  const resetTo = useCallback(
    (nextDraft: CustomProviderFormDraft, editing: boolean) => {
      s.setDraft(nextDraft);
      s.setIsEditing(editing);
      s.setErrorMessage(null);
      s.setSavedMessage(null);
    },
    [s],
  );
  const onLoadOllamaPreset = useCallback(() => {
    resetTo(createOllamaPresetDraft(), false);
  }, [resetTo]);
  const onLoadLmStudioPreset = useCallback(() => {
    resetTo(createLmStudioPresetDraft(), false);
  }, [resetTo]);
  const onResetForm = useCallback(() => {
    resetTo(createEmptyCustomDraft(), false);
  }, [resetTo]);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      s.setErrorMessage(null);
      s.setSavedMessage(null);
      try {
        saveMutate(buildCustomProviderPayload(draft));
      } catch (err) {
        s.setErrorMessage(err instanceof Error ? err.message : "Invalid custom provider settings.");
      }
    },
    [draft, s, saveMutate],
  );
  return { onLoadOllamaPreset, onLoadLmStudioPreset, onResetForm, onSubmit };
}

function useCustomStatusCallbacks(
  draftProviderId: string,
  isEditing: boolean,
  s: CustomControllerSetters,
) {
  const onSaved = useCallback(
    (name: string) => {
      s.setErrorMessage(null);
      s.setSavedMessage(`Custom provider "${name}" saved to models.json.`);
      s.setDraft(createEmptyCustomDraft());
      s.setIsEditing(false);
    },
    [s],
  );
  const onDeleted = useCallback(
    (providerId: string) => {
      s.setErrorMessage(null);
      s.setSavedMessage(`Deleted custom provider "${providerId}".`);
      if (isEditing && draftProviderId === providerId) {
        s.setDraft(createEmptyCustomDraft());
        s.setIsEditing(false);
      }
    },
    [draftProviderId, isEditing, s],
  );
  const onFailed = useCallback(
    (msg: string) => {
      s.setSavedMessage(null);
      s.setErrorMessage(msg);
    },
    [s],
  );
  return { onSaved, onDeleted, onFailed };
}

export function useCustomProvidersController() {
  const [draft, setDraft] = useState<CustomProviderFormDraft>(createEmptyCustomDraft);
  const [isEditing, setIsEditing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const setters = useMemo<CustomControllerSetters>(
    () => ({ setDraft, setIsEditing, setSavedMessage, setErrorMessage }),
    [],
  );
  const status = useCustomStatusCallbacks(draft.providerId, isEditing, setters);
  const fields = useCustomDraftFieldHandlers(setDraft);
  const { saveMutation, deleteMutation } = useCustomProviderMutations(
    status.onSaved,
    status.onDeleted,
    status.onFailed,
    setDeletingId,
  );
  const { loadingEditId, onEditClick } = useCustomEditLoader(setters);
  const onDeleteClick = useCallback(
    (id: string) => {
      deleteMutation.mutate(id);
    },
    [deleteMutation],
  );
  const formActions = useCustomFormActions(draft, setters, saveMutation.mutate);
  return {
    draft,
    isEditing,
    loadingEditId,
    deletingId,
    savedMessage,
    errorMessage,
    isSaving: saveMutation.isPending,
    fields,
    onEditClick,
    onDeleteClick,
    ...formActions,
  };
}
