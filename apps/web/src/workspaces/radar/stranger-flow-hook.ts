import {
  type ReplyCapStatus,
  type ReplyScaffold,
  type ReplyScaffoldId,
  detectAiSlop,
  lintReply,
} from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { type SyntheticEvent, useCallback, useRef, useState } from "react";
import { copyWithCallback, extractXPostIdFromUrl, logHumanReply, queryKeys } from "../../lib";

export interface StrangerFlowState {
  readonly threadUrl: string;
  readonly targetHandle: string;
  readonly readSummary: string;
  readonly didReadFullPost: boolean;
  readonly didFollowFirst: boolean;
  readonly selectedScaffold: ReplyScaffoldId;
  readonly replyBody: string;
  readonly isMutual: boolean;
  readonly frictionConfirmed: boolean;
}

const INITIAL_FLOW: StrangerFlowState = {
  threadUrl: "",
  targetHandle: "",
  readSummary: "",
  didReadFullPost: false,
  didFollowFirst: false,
  selectedScaffold: "question",
  replyBody: "",
  isMutual: false,
  frictionConfirmed: false,
};

function validateStrangerSubmit(
  flow: StrangerFlowState,
  cleanHandle: string,
  capStatus: ReplyCapStatus,
): string | null {
  if (!flow.didReadFullPost || !flow.didFollowFirst) {
    return "Complete Steps 2 and 3 (Read to the end + Follow first) before logging your reply.";
  }
  if (cleanHandle.length === 0) {
    return "Enter the stranger's @handle in Step 2.";
  }
  const trimmed = flow.replyBody.trim();
  if (trimmed.length === 0) {
    return "Write one specific question or standalone reply before logging.";
  }
  if (
    !lintReply(trimmed).passed ||
    detectAiSlop(trimmed, { parentPostText: flow.readSummary }).isSlop
  ) {
    return 'Fix flagged generic slop, AI-slop, or receptionist reply ("great post, bro" / "Thanks!") before logging.';
  }
  if (capStatus === "friction" && !flow.frictionConfirmed) {
    return "Confirm the 80/day cap notice before logging another reply.";
  }
  return null;
}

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

function useActionHandlers(
  flow: StrangerFlowState,
  setFlow: React.Dispatch<React.SetStateAction<StrangerFlowState>>,
  readStartMsRef: { current: number | null },
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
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
  const onLoadResponder = useCallback(
    (handle: string, note: string) => {
      readStartMsRef.current = Date.now();
      setFlow((prev) => ({
        ...prev,
        targetHandle: handle,
        readSummary: note,
        didReadFullPost: false,
        didFollowFirst: false,
      }));
      setErrorMessage(null);
      setSavedMessage(
        `Loaded @${handle.replace(/^@+/u, "")} into Step 2. Read their note and follow first.`,
      );
    },
    [readStartMsRef, setErrorMessage, setFlow, setSavedMessage],
  );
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
  return { onInsertQuestion, onInsertWhatBuilding, onLoadResponder, onCopyReply };
}

function submitStrangerReply(
  flow: StrangerFlowState,
  capStatus: ReplyCapStatus,
  readStartMs: number | null,
  mutate: ReturnType<typeof useStrangerLogMutation>["mutate"],
  setErrorMessage: (m: string | null) => void,
) {
  const cleanHandle = flow.targetHandle.trim().replace(/^@+/u, "");
  const err = validateStrangerSubmit(flow, cleanHandle, capStatus);
  if (err !== null) {
    setErrorMessage(err);
    return;
  }
  const dwellSeconds = Math.max(1, Math.round((Date.now() - (readStartMs ?? Date.now())) / 1000));
  mutate({
    targetHandle: cleanHandle,
    targetXPostId: extractXPostIdFromUrl(flow.threadUrl),
    targetPostUrl: flow.threadUrl.trim() || null,
    replyBody: flow.replyBody.trim(),
    scaffoldUsed: flow.selectedScaffold,
    isMutual: flow.isMutual,
    isStrangerRoom: true,
    dwellSeconds,
  });
}

export function useStrangerRoomFlow(capStatus: ReplyCapStatus) {
  const [flow, setFlow] = useState<StrangerFlowState>(INITIAL_FLOW);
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
    setFlow((prev) => ({ ...INITIAL_FLOW, threadUrl: prev.threadUrl }));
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
