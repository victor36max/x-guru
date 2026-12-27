import { type Dispatch, type SetStateAction, useCallback, useRef } from "react";
import {
  type CustomModelDraftRow,
  type CustomProviderFormDraft,
  createEmptyModelRow,
  isCompatibleApiValue,
} from "./ai-custom-provider-helpers";

function useCustomScalarFieldHandlers(setDraft: Dispatch<SetStateAction<CustomProviderFormDraft>>) {
  const onProviderIdChange = useCallback(
    (providerId: string) => {
      setDraft((c) => ({ ...c, providerId }));
    },
    [setDraft],
  );
  const onNameChange = useCallback(
    (name: string) => {
      setDraft((c) => ({ ...c, name }));
    },
    [setDraft],
  );
  const onApiChange = useCallback(
    (next: string | null) => {
      if (next !== null && isCompatibleApiValue(next)) {
        setDraft((c) => ({ ...c, api: next }));
      }
    },
    [setDraft],
  );
  const onBaseUrlChange = useCallback(
    (baseUrl: string) => {
      setDraft((c) => ({ ...c, baseUrl }));
    },
    [setDraft],
  );
  const onApiKeyChange = useCallback(
    (apiKey: string) => {
      setDraft((c) => ({
        ...c,
        apiKey,
        clearApiKey: apiKey.trim().length > 0 ? false : c.clearApiKey,
      }));
    },
    [setDraft],
  );
  return { onProviderIdChange, onNameChange, onApiChange, onBaseUrlChange, onApiKeyChange };
}

function useCustomClearFieldHandlers(setDraft: Dispatch<SetStateAction<CustomProviderFormDraft>>) {
  const onClearApiKeyChange = useCallback(
    (clearApiKey: boolean) => {
      setDraft((c) => ({ ...c, clearApiKey, apiKey: clearApiKey ? "" : c.apiKey }));
    },
    [setDraft],
  );
  const onClearHeadersChange = useCallback(
    (clearHeaders: boolean) => {
      setDraft((c) => ({ ...c, clearHeaders }));
    },
    [setDraft],
  );
  return { onClearApiKeyChange, onClearHeadersChange };
}

function useCustomListFieldHandlers(setDraft: Dispatch<SetStateAction<CustomProviderFormDraft>>) {
  const rowCounterRef = useRef(2);
  const onAddHeader = useCallback(() => {
    const id = rowCounterRef.current++;
    setDraft((c) => ({
      ...c,
      clearHeaders: false,
      headers: [...c.headers, { key: `hdr-${String(id)}`, headerName: "", headerValue: "" }],
    }));
  }, [setDraft]);
  const onHeaderChange = useCallback(
    (key: string, field: "headerName" | "headerValue", value: string) => {
      setDraft((c) => ({
        ...c,
        headers: c.headers.map((r) => (r.key === key ? { ...r, [field]: value } : r)),
      }));
    },
    [setDraft],
  );
  const onRemoveHeader = useCallback(
    (key: string) => {
      setDraft((c) => ({ ...c, headers: c.headers.filter((r) => r.key !== key) }));
    },
    [setDraft],
  );
  const onAddModel = useCallback(() => {
    const id = rowCounterRef.current++;
    setDraft((c) => ({ ...c, models: [...c.models, createEmptyModelRow(id)] }));
  }, [setDraft]);
  const onModelChange = useCallback(
    (key: string, patch: Partial<Omit<CustomModelDraftRow, "key">>) => {
      setDraft((c) => ({
        ...c,
        models: c.models.map((r) => (r.key === key ? { ...r, ...patch } : r)),
      }));
    },
    [setDraft],
  );
  const onRemoveModel = useCallback(
    (key: string) => {
      setDraft((c) => ({ ...c, models: c.models.filter((r) => r.key !== key) }));
    },
    [setDraft],
  );
  return { onAddHeader, onHeaderChange, onRemoveHeader, onAddModel, onModelChange, onRemoveModel };
}

export function useCustomDraftFieldHandlers(
  setDraft: Dispatch<SetStateAction<CustomProviderFormDraft>>,
) {
  const scalars = useCustomScalarFieldHandlers(setDraft);
  const clearFlags = useCustomClearFieldHandlers(setDraft);
  const lists = useCustomListFieldHandlers(setDraft);
  return { ...scalars, ...clearFlags, ...lists };
}
