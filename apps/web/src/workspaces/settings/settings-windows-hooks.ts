import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityWindow } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import { patchProfile, queryKeys } from "../../lib";
import { useSyncedDraft } from "./use-synced-draft";

function appendUniquePreset(
  prev: readonly AvailabilityWindow[],
  preset: AvailabilityWindow,
): readonly AvailabilityWindow[] {
  return prev.some((w) => w.startTime === preset.startTime && w.label === preset.label)
    ? prev
    : [...prev, preset];
}

function filterOutWindow(
  prev: readonly AvailabilityWindow[],
  targetTime: string,
  targetLabel: string,
): readonly AvailabilityWindow[] {
  return prev.filter((w) => !(w.startTime === targetTime && w.label === targetLabel));
}

function useSaveWindowsMutation(onSaved: () => void, setErrorMessage: (v: string | null) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nextWindows: readonly AvailabilityWindow[]) =>
      patchProfile({ availabilityWindowsJson: nextWindows }),
    onSuccess: () => {
      onSaved();
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not save availability windows.");
    },
  });
}

function useWindowsListState(initialWindows: readonly AvailabilityWindow[], revision: string) {
  const {
    value: windows,
    updateValue: updateWindows,
    resetDraft,
  } = useSyncedDraft(initialWindows, revision);
  const [label, setLabel] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearMessages = useCallback(() => {
    setSavedNotice(null);
    setErrorMessage(null);
  }, []);
  const onSaved = useCallback(() => {
    resetDraft();
    setSavedNotice("2-Hour Availability Windows saved.");
    setErrorMessage(null);
  }, [resetDraft]);
  const onError = useCallback((msg: string | null) => {
    setSavedNotice(null);
    setErrorMessage(msg);
  }, []);
  return {
    windows,
    updateWindows,
    label,
    setLabel,
    startTime,
    setStartTime,
    savedNotice,
    setSavedNotice,
    errorMessage,
    setErrorMessage,
    clearMessages,
    onSaved,
    onError,
  };
}

export function useWindowsHandlers(
  initialWindows: readonly AvailabilityWindow[],
  revision: string,
) {
  const st = useWindowsListState(initialWindows, revision);
  const mutation = useSaveWindowsMutation(st.onSaved, st.onError);

  const onAddPreset = useCallback(
    (preset: AvailabilityWindow) => {
      st.clearMessages();
      st.updateWindows((prev) => appendUniquePreset(prev, preset));
    },
    [st],
  );
  const onRemove = useCallback(
    (t: string, l: string) => {
      st.setSavedNotice(null);
      st.updateWindows((prev) => filterOutWindow(prev, t, l));
    },
    [st],
  );
  const onAddCustom = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = st.label.trim();
      if (trimmed.length === 0 || !/^\d{2}:\d{2}$/u.test(st.startTime)) {
        st.setErrorMessage("Enter a clear window label and HH:MM start time.");
        return;
      }
      st.clearMessages();
      st.updateWindows((prev) => [
        ...prev,
        { label: trimmed, startTime: st.startTime, durationMinutes: 120 },
      ]);
      st.setLabel("");
    },
    [st],
  );
  const onSave = useCallback(() => {
    st.clearMessages();
    mutation.mutate(st.windows);
  }, [mutation, st]);
  return { ...st, isPending: mutation.isPending, onAddPreset, onRemove, onAddCustom, onSave };
}
