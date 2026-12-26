import { useCallback, useRef, useState } from "react";

function buildInitialRowKeys(count: number, prefix: string): string[] {
  return Array.from({ length: count }, (_, idx) => `${prefix}-${String(idx + 1)}`);
}

export function useStableRowKeys(initialCount: number, prefix: string) {
  const nextIdRef = useRef(initialCount + 1);
  const [rowKeys, setRowKeys] = useState<readonly string[]>(() =>
    buildInitialRowKeys(initialCount, prefix),
  );
  const appendRowKey = useCallback(() => {
    const nextKey = `${prefix}-${String(nextIdRef.current)}`;
    nextIdRef.current += 1;
    setRowKeys((prev) => [...prev, nextKey]);
  }, [prefix]);
  const removeRowKeyAt = useCallback((idx: number) => {
    setRowKeys((prev) => prev.filter((_, i) => i !== idx));
  }, []);
  return { rowKeys, appendRowKey, removeRowKeyAt };
}
