import { useCallback, useState } from "react";

interface DraftRecord<T> {
  readonly revision: string;
  readonly value: T;
}

export function useSyncedDraft<T>(source: T, revision: string) {
  const [draft, setDraft] = useState<DraftRecord<T> | null>(null);
  const value = draft !== null && draft.revision === revision ? draft.value : source;

  const setValue = useCallback(
    (next: T) => {
      setDraft({ revision, value: next });
    },
    [revision],
  );

  const updateValue = useCallback(
    (updater: (current: T) => T) => {
      setDraft((prev) => {
        const current = prev !== null && prev.revision === revision ? prev.value : source;
        return { revision, value: updater(current) };
      });
    },
    [revision, source],
  );

  const resetDraft = useCallback(() => {
    setDraft(null);
  }, []);

  return { value, setValue, updateValue, resetDraft };
}
