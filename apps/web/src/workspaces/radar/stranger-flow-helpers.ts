import { type ReplyCapStatus, type ReplyScaffoldId, detectAiSlop, lintReply } from "@x-guru/core";
import { extractXPostIdFromUrl, type logHumanReply } from "../../lib";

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

export const INITIAL_STRANGER_FLOW: StrangerFlowState = {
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

export function validateStrangerSubmit(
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

export function submitStrangerReply(
  flow: StrangerFlowState,
  capStatus: ReplyCapStatus,
  readStartMs: number | null,
  mutate: (input: Parameters<typeof logHumanReply>[0]) => void,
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
