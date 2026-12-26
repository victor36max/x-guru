import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback } from "react";

export function useCheckedToggle(
  setter: (next: boolean) => void,
  onAfterToggle?: () => void,
): (state: CheckedState) => void {
  return useCallback(
    (state: CheckedState) => {
      setter(state === true);
      onAfterToggle?.();
    },
    [onAfterToggle, setter],
  );
}

export function makeMatrixCellKey(topic: string, shape: string): string {
  return `${topic}::${shape}`;
}

export function buildMatrixCellLookup<T extends { readonly topic: string; readonly shape: string }>(
  cells: readonly T[],
): ReadonlyMap<string, T> {
  return new Map(cells.map((cell) => [makeMatrixCellKey(cell.topic, cell.shape), cell]));
}
