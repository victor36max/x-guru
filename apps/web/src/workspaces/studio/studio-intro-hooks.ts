import { validateFourLineIntro } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createIntroVersion, pinIntroVersion, queryKeys } from "../../lib";
import { copyTextToClipboard, formatMmSs } from "./studio-state";

function useIntroCountdown(initialLockSeconds: number) {
  const [remainingSec, setRemainingSec] = useState(initialLockSeconds);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    const id =
      timerRunning && remainingSec > 0
        ? window.setInterval(() => {
            setRemainingSec((prev) => {
              if (prev <= 1) {
                setTimerRunning(false);
                return 0;
              }
              return prev - 1;
            });
          }, 1000)
        : null;
    return () => {
      if (id !== null) {
        window.clearInterval(id);
      }
    };
  }, [remainingSec, timerRunning]);

  const start = useCallback(() => {
    setTimerRunning(true);
  }, []);
  const stop = useCallback(() => {
    setTimerRunning(false);
  }, []);
  const reset = useCallback(() => {
    setTimerRunning(false);
    setRemainingSec(initialLockSeconds);
  }, [initialLockSeconds]);

  return {
    remainingSec,
    timerRunning,
    isLocked: remainingSec <= 0,
    elapsedSec: Math.max(0, initialLockSeconds - remainingSec),
    start,
    stop,
    reset,
  };
}

function useIntroMutations(
  lines: { line1: string; line2: string; line3: string; line4: string },
  versionsCount: number,
  elapsedSec: number,
  stopTimer: () => void,
  setSavedNotice: (v: string | null) => void,
  setErrorMessage: (v: string | null) => void,
) {
  const queryClient = useQueryClient();
  const createMutation = useMutation({
    mutationFn: () =>
      createIntroVersion({
        line1Number: lines.line1.trim(),
        line2Role: lines.line2.trim(),
        line3Splinter: lines.line3.trim(),
        line4Who: lines.line4.trim(),
        durationSec: elapsedSec,
        isPinned: versionsCount === 0,
      }),
    onSuccess: (res) => {
      stopTimer();
      setErrorMessage(null);
      setSavedNotice(
        `Saved intro v${String(res.intro.versionNumber)} (${formatMmSs(elapsedSec)}).`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.intros });
    },
    onError: (err) => {
      setSavedNotice(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save intro version.");
    },
  });
  const pinMutation = useMutation({
    mutationFn: (id: string) => pinIntroVersion(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.intros });
    },
  });
  return { createMutation, pinMutation };
}

function useIntroActionHandlers(
  lines: { line1: string; line2: string; line3: string; line4: string },
  combinedText: string,
  createMutate: () => void,
  pinMutate: (id: string) => void,
  onSendIntroToComposer: (body: string) => void,
  setSavedNotice: (v: string | null) => void,
  setErrorMessage: (v: string | null) => void,
) {
  const handleSave = useCallback(() => {
    const anyEmpty =
      lines.line1.trim().length === 0 ||
      lines.line2.trim().length === 0 ||
      lines.line3.trim().length === 0 ||
      lines.line4.trim().length === 0;
    if (anyEmpty) {
      setErrorMessage("Fill all 4 intro lines before saving a version.");
      return;
    }
    setErrorMessage(null);
    createMutate();
  }, [createMutate, lines.line1, lines.line2, lines.line3, lines.line4, setErrorMessage]);
  const handleCopy = useCallback(() => {
    if (combinedText.length > 0) {
      void (async () => {
        if (await copyTextToClipboard(combinedText)) {
          setSavedNotice("Copied 4-line intro to clipboard.");
        }
      })();
    }
  }, [combinedText, setSavedNotice]);
  const handleShip = useCallback(() => {
    if (combinedText.length > 0) {
      onSendIntroToComposer(combinedText);
    }
  }, [combinedText, onSendIntroToComposer]);
  const handlePin = useCallback(
    (id: string) => {
      pinMutate(id);
    },
    [pinMutate],
  );
  return { handleSave, handleCopy, handleShip, handlePin };
}

function useIntroLinesState() {
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [line3, setLine3] = useState("");
  const [line4, setLine4] = useState("");
  const validation = useMemo(
    () => validateFourLineIntro({ line1, line2, line3, line4 }),
    [line1, line2, line3, line4],
  );
  const combinedText = useMemo(
    () =>
      [line1.trim(), line2.trim(), line3.trim(), line4.trim()]
        .filter((l) => l.length > 0)
        .join("\n\n"),
    [line1, line2, line3, line4],
  );
  return {
    line1,
    setLine1,
    line2,
    setLine2,
    line3,
    setLine3,
    line4,
    setLine4,
    validation,
    combinedText,
  };
}

export function useIntroStudioController(
  versionsCount: number,
  initialLockSeconds: number,
  onSendIntroToComposer: (body: string) => void,
) {
  const timer = useIntroCountdown(initialLockSeconds);
  const lines = useIntroLinesState();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const rawLines = {
    line1: lines.line1,
    line2: lines.line2,
    line3: lines.line3,
    line4: lines.line4,
  };
  const { createMutation, pinMutation } = useIntroMutations(
    rawLines,
    versionsCount,
    timer.elapsedSec,
    timer.stop,
    setSavedNotice,
    setErrorMessage,
  );
  const handlers = useIntroActionHandlers(
    rawLines,
    lines.combinedText,
    createMutation.mutate,
    pinMutation.mutate,
    onSendIntroToComposer,
    setSavedNotice,
    setErrorMessage,
  );

  return {
    timer,
    ...lines,
    savedNotice,
    errorMessage,
    createPending: createMutation.isPending,
    pinPending: pinMutation.isPending,
    ...handlers,
  };
}
