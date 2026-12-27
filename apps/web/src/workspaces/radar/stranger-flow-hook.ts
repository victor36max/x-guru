import type { ReplyCapStatus, ReplyScaffold } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { type SyntheticEvent, useCallback, useRef, useState } from "react";
import { copyWithCallback, logHumanReply, queryKeys } from "../../lib";
import {
  INITIAL_STRANGER_FLOW,
  type StrangerFlowState,
  submitStrangerReply,
} from "./stranger-flow-helpers";

export type { StrangerFlowState } from "./stranger-flow-helpers";

function useStrangerLogMutation(
  onSuccess: (handle: string, dailyCount: number) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logHumanReply,
    onSuccess: (res) => {
      onSuccess(res.reply.targetHandle, res.dailyCount);
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarReplies });
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not log Stranger-Room reply.");
    },
  });
}

function useTextStepHandlers(
  patch: <K extends keyof StrangerFlowState>(key: K, value: StrangerFlowState[K]) => void,
  readStartMsRef: { current: number | null },
) {
  const onTargetHandleChange = useCallback(
    (v: string) => {
      patch("targetHandle", v);
    },
    [patch],
  );
  const onThreadUrlChange = useCallback(
    (v: string) => {
      patch("threadUrl", v);
    },
    [patch],
  );
  const onReadSummaryChange = useCallback(
    (v: string) => {
      if (readStartMsRef.current === null && v.length > 0) {
        readStartMsRef.current = Date.now();
      }
      patch("readSummary", v);
    },
    [patch, readStartMsRef],
  );
  const onReplyBodyChange = useCallback(
    (v: string) => {
      patch("replyBody", v);
    },
    [patch],
  );
  const onSelectScaffold = useCallback(
    (s: ReplyScaffold) => {
      patch("selectedScaffold", s.id);
    },
    [patch],
  );
  return {
    onTargetHandleChange,
    onThreadUrlChange,
    onReadSummaryChange,
    onReplyBodyChange,
    onSelectScaffold,
  };
}

function useStepInputHandlers(
  patch: <K extends keyof StrangerFlowState>(key: K, value: StrangerFlowState[K]) => void,
  readStartMsRef: { current: number | null },
) {
  const text = useTextStepHandlers(patch, readStartMsRef);
  const onDidReadChange = useCallback(
    (c: CheckedState) => {
      patch("didReadFullPost", c === true);
    },
    [patch],
  );
  const onDidFollowChange = useCallback(
    (c: CheckedState) => {
      patch("didFollowFirst", c === true);
    },
    [patch],
  );
  const onMutualChange = useCallback(
    (c: CheckedState) => {
      patch("isMutual", c === true);
    },
    [patch],
  );
  const onFrictionChange = useCallback(
    (c: CheckedState) => {
      patch("frictionConfirmed", c === true);
    },
    [patch],
  );
  return { ...text, onDidReadChange, onDidFollowChange, onMutualChange, onFrictionChange };
}

function useLoadTargetHandlers(
  setFlow: React.Dispatch<React.SetStateAction<StrangerFlowState>>,
  readStartMsRef: { current: number | null },
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const loadTarget = useCallback(
    (patchFields: Partial<StrangerFlowState>, message: string) => {
      readStartMsRef.current = Date.now();
      setFlow((prev) => ({
        ...prev,
        ...patchFields,
        didReadFullPost: false,
        didFollowFirst: false,
      }));
      setErrorMessage(null);
      setSavedMessage(message);
    },
    [readStartMsRef, setErrorMessage, setFlow, setSavedMessage],
  );
  const onLoadResponder = useCallback(
    (handle: string, note: string) => {
      loadTarget(
        { targetHandle: handle, readSummary: note },
        `Loaded @${handle.replace(/^@+/u, "")} into Step 2. Read their note and follow first.`,
      );
    },
    [loadTarget],
  );
  const onLoadDailyTarget = useCallback(
    (handle: string, isMutual: boolean) => {
      const clean = handle.replace(/^@+/u, "");
      loadTarget(
        { targetHandle: clean, isMutual },
        `Loaded @${clean} from Daily 5-Reply Target List into Step 2. Read their post and follow first.`,
      );
    },
    [loadTarget],
  );
  return { onLoadResponder, onLoadDailyTarget };
}

function useActionHandlers(
  flow: StrangerFlowState,
  setFlow: React.Dispatch<React.SetStateAction<StrangerFlowState>>,
  readStartMsRef: { current: number | null },
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const loadHandlers = useLoadTargetHandlers(
    setFlow,
    readStartMsRef,
    setSavedMessage,
    setErrorMessage,
  );
  const onInsertQuestion = useCallback(
    (q: string) => {
      setFlow((prev) => ({
        ...prev,
        selectedScaffold: "question",
        replyBody: prev.replyBody.trim().length === 0 ? q : `${prev.replyBody.trim()} ${q}`,
      }));
    },
    [setFlow],
  );
  const onInsertWhatBuilding = useCallback(() => {
    onInsertQuestion("What are you building?");
  }, [onInsertQuestion]);
  const onCopyReply = useCallback(() => {
    const trimmed = flow.replyBody.trim();
    if (trimmed.length === 0) {
      setErrorMessage("Write your standalone reply before copying.");
      return;
    }
    copyWithCallback(trimmed, (copied) => {
      setErrorMessage(null);
      setSavedMessage(copied ? "Copied Stranger-Room reply to clipboard." : "Copy reply manually.");
    });
  }, [flow.replyBody, setErrorMessage, setSavedMessage]);
  return { ...loadHandlers, onInsertQuestion, onInsertWhatBuilding, onCopyReply };
}

export function useStrangerRoomFlow(capStatus: ReplyCapStatus) {
  const [flow, setFlow] = useState<StrangerFlowState>(INITIAL_STRANGER_FLOW);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const readStartMsRef = useRef<number | null>(null);
  const patch = useCallback(
    <K extends keyof StrangerFlowState>(key: K, value: StrangerFlowState[K]) => {
      setFlow((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );
  const onLogged = useCallback((handle: string, dailyCount: number) => {
    setFlow((prev) => ({ ...INITIAL_STRANGER_FLOW, threadUrl: prev.threadUrl }));
    readStartMsRef.current = null;
    setErrorMessage(null);
    setSavedMessage(`Logged Stranger-Room reply to @${handle} (${String(dailyCount)}/80 today).`);
  }, []);
  const logMutation = useStrangerLogMutation(onLogged, setErrorMessage);
  const inputHandlers = useStepInputHandlers(patch, readStartMsRef);
  const actionHandlers = useActionHandlers(
    flow,
    setFlow,
    readStartMsRef,
    setSavedMessage,
    setErrorMessage,
  );
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      submitStrangerReply(
        flow,
        capStatus,
        readStartMsRef.current,
        logMutation.mutate,
        setErrorMessage,
      );
    },
    [capStatus, flow, logMutation.mutate],
  );
  return {
    flow,
    savedMessage,
    errorMessage,
    isPending: logMutation.isPending,
    handleSubmit,
    ...inputHandlers,
    ...actionHandlers,
  };
}
