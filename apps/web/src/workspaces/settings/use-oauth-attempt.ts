import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  answerAiOAuthPrompt,
  cancelAiOAuth,
  invalidateAiProviderQueries,
  startAiOAuth,
} from "../../lib";
import {
  INITIAL_OAUTH_STATE,
  type OAuthAttemptState,
  applyInitialSnapshot,
  applyOAuthEvent,
  parseOAuthEventPayload,
} from "./oauth-event-parser";

const SSE_EVENT_TYPES = [
  "auth_url",
  "device_code",
  "info",
  "progress",
  "prompt",
  "done",
  "error",
] as const;

function handleSseError(
  isTerminal: () => boolean,
  finish: () => void,
  setState: Dispatch<SetStateAction<OAuthAttemptState>>,
): void {
  if (isTerminal()) {
    return;
  }
  finish();
  setState((prev) =>
    prev.phase === "done" || prev.phase === "error"
      ? prev
      : {
          ...prev,
          phase: "error",
          errorMessage: "Lost connection to the local OAuth stream. Restart to try again.",
        },
  );
}

function openAttemptEventSource(
  attemptId: string,
  answeredPromptIdsRef: { current: Set<string> },
  setState: Dispatch<SetStateAction<OAuthAttemptState>>,
  queryClient: QueryClient,
  onTerminal: () => void,
): EventSource | null {
  if (typeof EventSource === "undefined") {
    return null;
  }
  const es = new EventSource(`/api/ai/auth/stream/${encodeURIComponent(attemptId)}`);
  let terminal = false;
  const finish = () => {
    terminal = true;
    es.close();
    onTerminal();
  };
  const handleEvent = (rawEvent: Event) => {
    if (!(rawEvent instanceof MessageEvent) || typeof rawEvent.data !== "string") {
      return;
    }
    const parsed = parseOAuthEventPayload(rawEvent.data);
    if (parsed === null) {
      return;
    }
    if (parsed.type === "prompt" && answeredPromptIdsRef.current.has(parsed.prompt.promptId)) {
      return;
    }
    setState((prev) => applyOAuthEvent(prev, parsed));
    if (parsed.type === "done" || parsed.type === "error") {
      finish();
      if (parsed.type === "done") {
        invalidateAiProviderQueries(queryClient);
      }
    }
  };
  for (const evtType of SSE_EVENT_TYPES) {
    es.addEventListener(evtType, handleEvent);
  }
  es.addEventListener("error", () => {
    handleSseError(() => terminal, finish, setState);
  });
  return es;
}

function useDeviceCodeCountdown(
  expiresAtMs: number | null,
  active: boolean,
  setState: Dispatch<SetStateAction<OAuthAttemptState>>,
) {
  useEffect(() => {
    const id =
      active && expiresAtMs !== null
        ? window.setInterval(() => {
            const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
            setState((prev) =>
              prev.secondsRemaining === remaining ? prev : { ...prev, secondsRemaining: remaining },
            );
          }, 1000)
        : undefined;
    return id === undefined
      ? undefined
      : () => {
          window.clearInterval(id);
        };
  }, [active, expiresAtMs, setState]);
}

function useSubmitOAuthAnswer(
  activeAttemptRef: { current: string | null },
  answeredPromptIdsRef: { current: Set<string> },
  pendingPromptId: string | undefined,
  setState: Dispatch<SetStateAction<OAuthAttemptState>>,
) {
  return useCallback(
    async (value: string) => {
      const attemptId = activeAttemptRef.current;
      if (attemptId === null) {
        return;
      }
      const trimmed = value.trim();
      if (trimmed.length === 0) {
        setState((prev) => ({ ...prev, errorMessage: "Enter a value before submitting." }));
        return;
      }
      setState((prev) => ({ ...prev, answering: true, errorMessage: null }));
      try {
        await answerAiOAuthPrompt(attemptId, trimmed, pendingPromptId);
        if (pendingPromptId !== undefined) {
          answeredPromptIdsRef.current.add(pendingPromptId);
        }
        setState((prev) => {
          const isSamePrompt =
            pendingPromptId === undefined || prev.pendingPrompt?.promptId === pendingPromptId;
          if (!isSamePrompt) {
            return { ...prev, answering: false };
          }
          return {
            ...prev,
            answering: false,
            phase: prev.phase === "waiting_prompt" ? "working" : prev.phase,
            pendingPrompt: null,
          };
        });
      } catch (err) {
        setState((prev) => ({
          ...prev,
          answering: false,
          errorMessage: err instanceof Error ? err.message : "Could not submit sign-in response.",
        }));
      }
    },
    [activeAttemptRef, answeredPromptIdsRef, pendingPromptId, setState],
  );
}

interface AttemptRefs {
  readonly sourceRef: { current: EventSource | null };
  readonly activeAttemptRef: { current: string | null };
  readonly terminalRef: { current: boolean };
  readonly answeredPromptIdsRef: { current: Set<string> };
}

async function startAttemptFlow(
  providerId: string,
  refs: AttemptRefs,
  queryClient: QueryClient,
  setState: Dispatch<SetStateAction<OAuthAttemptState>>,
  isDisposed: () => boolean,
): Promise<void> {
  try {
    const { attempt } = await startAiOAuth(providerId, "oauth");
    if (isDisposed()) {
      void cancelAiOAuth(attempt.attemptId).catch(() => {});
      return;
    }
    refs.activeAttemptRef.current = attempt.attemptId;
    for (const notice of attempt.notices) {
      if (notice.type === "prompt" && notice.prompt.promptId !== attempt.pendingPrompt?.promptId) {
        refs.answeredPromptIdsRef.current.add(notice.prompt.promptId);
      }
    }
    const hydrated = applyInitialSnapshot(attempt);
    setState(hydrated);
    if (hydrated.phase === "done" || hydrated.phase === "error") {
      refs.terminalRef.current = true;
      if (hydrated.phase === "done") {
        invalidateAiProviderQueries(queryClient);
      }
      return;
    }
    refs.sourceRef.current = openAttemptEventSource(
      attempt.attemptId,
      refs.answeredPromptIdsRef,
      setState,
      queryClient,
      () => {
        refs.terminalRef.current = true;
      },
    );
  } catch (err) {
    if (isDisposed()) {
      return;
    }
    refs.terminalRef.current = true;
    setState({
      ...INITIAL_OAUTH_STATE,
      phase: "error",
      errorMessage: err instanceof Error ? err.message : "Could not start OAuth sign-in.",
    });
  }
}

function teardownAttemptRefs(refs: AttemptRefs): void {
  if (refs.sourceRef.current !== null) {
    refs.sourceRef.current.close();
    refs.sourceRef.current = null;
  }
  const currentId = refs.activeAttemptRef.current;
  if (currentId !== null && !refs.terminalRef.current) {
    refs.terminalRef.current = true;
    refs.activeAttemptRef.current = null;
    void cancelAiOAuth(currentId).catch(() => {});
  }
}

export function useOAuthAttempt(providerId: string) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<OAuthAttemptState>(() => ({
    ...INITIAL_OAUTH_STATE,
    phase: "starting",
  }));
  const sourceRef = useRef<EventSource | null>(null);
  const activeAttemptRef = useRef<string | null>(null);
  const terminalRef = useRef(false);
  const answeredPromptIdsRef = useRef<Set<string>>(new Set());

  const cancelActiveAttempt = useCallback(() => {
    teardownAttemptRefs({ sourceRef, activeAttemptRef, terminalRef, answeredPromptIdsRef });
  }, []);

  useEffect(() => {
    let disposed = false;
    terminalRef.current = false;
    answeredPromptIdsRef.current = new Set();
    const refs: AttemptRefs = { sourceRef, activeAttemptRef, terminalRef, answeredPromptIdsRef };
    void startAttemptFlow(providerId, refs, queryClient, setState, () => disposed);
    return () => {
      disposed = true;
      cancelActiveAttempt();
    };
  }, [cancelActiveAttempt, providerId, queryClient]);

  const isCounting = state.phase === "working" || state.phase === "waiting_prompt";
  useDeviceCodeCountdown(state.deviceCode?.expiresAtMs ?? null, isCounting, setState);
  const submitAnswer = useSubmitOAuthAnswer(
    activeAttemptRef,
    answeredPromptIdsRef,
    state.pendingPrompt?.promptId,
    setState,
  );
  return { state, submitAnswer, cancelActiveAttempt };
}
