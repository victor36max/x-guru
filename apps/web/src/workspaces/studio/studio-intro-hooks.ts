import { validateFourLineIntro } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createIntroVersion, pinIntroVersion, queryKeys, useAgentIntroStage } from "../../lib";
import { copyTextToClipboard, formatMmSs } from "./studio-state";

function useIntroCountdown(initialLockSeconds: number) {
  const [remainingSec, setRemainingSec] = useState(initialLockSeconds);
  const [timerRunning, setTimerRunning] = useState(false);
  const isLocked = remainingSec <= 0;

  useEffect(() => {
    const id = timerRunning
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
  }, [timerRunning]);

  const start = useCallback(() => {
    if (!isLocked) {
      setTimerRunning(true);
    }
  }, [isLocked]);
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
    isLocked,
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

const EMPTY_INTRO_LINES = { line1: "", line2: "", line3: "", line4: "" };

function useIntroLineSetters(
  updateSlot: (key: keyof typeof EMPTY_INTRO_LINES, value: string) => void,
) {
  return {
    setLine1: useCallback(
      (v: string) => {
        updateSlot("line1", v);
      },
      [updateSlot],
    ),
    setLine2: useCallback(
      (v: string) => {
        updateSlot("line2", v);
      },
      [updateSlot],
    ),
    setLine3: useCallback(
      (v: string) => {
        updateSlot("line3", v);
      },
      [updateSlot],
    ),
    setLine4: useCallback(
      (v: string) => {
        updateSlot("line4", v);
      },
      [updateSlot],
    ),
  };
}

function useIntroLinesState(onFirstInput: () => void) {
  const [raw, setRaw] = useState(EMPTY_INTRO_LINES);
  const updateSlot = useCallback(
    (key: keyof typeof EMPTY_INTRO_LINES, value: string) => {
      if (value.trim().length > 0) {
        onFirstInput();
      }
      setRaw((prev) => ({ ...prev, [key]: value }));
    },
    [onFirstInput],
  );
  const setters = useIntroLineSetters(updateSlot);
  const clearAll = useCallback(() => {
    setRaw(EMPTY_INTRO_LINES);
  }, []);
  const stageLinesWithoutTimer = useCallback((staged: readonly string[]) => {
    setRaw({
      line1: staged[0] ?? "",
      line2: staged[1] ?? "",
      line3: staged[2] ?? "",
      line4: staged[3] ?? "",
    });
  }, []);
  const validation = useMemo(() => validateFourLineIntro(raw), [raw]);
  const combinedText = useMemo(
    () =>
      [raw.line1.trim(), raw.line2.trim(), raw.line3.trim(), raw.line4.trim()]
        .filter((l) => l.length > 0)
        .join("\n\n"),
    [raw],
  );
  return {
    ...raw,
    rawLines: raw,
    ...setters,
    clearAll,
    stageLinesWithoutTimer,
    validation,
    combinedText,
  };
}

function useIntroResetHandler(
  timer: ReturnType<typeof useIntroCountdown>,
  clearAll: () => void,
  setSavedNotice: (v: string | null) => void,
  setErrorMessage: (v: string | null) => void,
) {
  return useCallback(() => {
    const wasLocked = timer.isLocked;
    timer.reset();
    if (wasLocked) {
      clearAll();
      setSavedNotice(null);
      setErrorMessage(null);
    }
  }, [clearAll, setErrorMessage, setSavedNotice, timer]);
}

function useIntroAgentStaging(
  stageLinesWithoutTimer: (lines: readonly string[]) => void,
  setSavedNotice: (v: string | null) => void,
  setErrorMessage: (v: string | null) => void,
): void {
  const handleStage = useCallback(
    (stagedLines: readonly string[]) => {
      if (stagedLines.length === 0) {
        return;
      }
      stageLinesWithoutTimer(stagedLines);
      setErrorMessage(null);
      setSavedNotice("Staged 4-line intro from agent — review and edit (timer not auto-locked).");
    },
    [setErrorMessage, setSavedNotice, stageLinesWithoutTimer],
  );
  useAgentIntroStage(handleStage);
}

export function useIntroStudioController(
  versionsCount: number,
  initialLockSeconds: number,
  onSendIntroToComposer: (body: string) => void,
) {
  const timer = useIntroCountdown(initialLockSeconds);
  const autoStart = useCallback(() => {
    if (!timer.timerRunning && !timer.isLocked) {
      timer.start();
    }
  }, [timer]);
  const lines = useIntroLinesState(autoStart);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  useIntroAgentStaging(lines.stageLinesWithoutTimer, setSavedNotice, setErrorMessage);
  const { createMutation, pinMutation } = useIntroMutations(
    lines.rawLines,
    versionsCount,
    timer.elapsedSec,
    timer.stop,
    setSavedNotice,
    setErrorMessage,
  );
  const handlers = useIntroActionHandlers(
    lines.rawLines,
    lines.combinedText,
    createMutation.mutate,
    pinMutation.mutate,
    onSendIntroToComposer,
    setSavedNotice,
    setErrorMessage,
  );
  const reset = useIntroResetHandler(timer, lines.clearAll, setSavedNotice, setErrorMessage);
  return {
    timer: { ...timer, reset },
    ...lines,
    savedNotice,
    errorMessage,
    createPending: createMutation.isPending,
    pinPending: pinMutation.isPending,
    ...handlers,
  };
}
