import {
  type AvailabilityWindow,
  checkDishwasherClarity,
  classifyStrangerPost,
  evaluatePublishGate,
  evaluateSelfCompetitionSpacing,
  extractNumericClaims,
  splitExternalLinks,
  validateSendability,
} from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useMemo, useState } from "react";
import type { SelectOption } from "../../components/ui";
import type { PublishPostResponseDto, QueuePostResponseDto } from "../../lib";
import type { GateChecksState } from "./studio-gate-sections";
import {
  type StudioDraftState,
  buildAvailabilitySlotOptions,
  copyTextToClipboard,
  extractFirstTwoLines,
} from "./studio-state";

export function buildInitialGateChecks(
  draft: StudioDraftState,
  windows: readonly AvailabilityWindow[],
): GateChecksState {
  const { line1 } = extractFirstTwoLines(draft.body);
  return {
    strangerLegible: classifyStrangerPost(draft.body).grade === "S",
    stopForLineOne: checkDishwasherClarity(line1).passed,
    clearSendability: validateSendability({
      recipient: draft.sendabilityWho,
      reason: draft.sendabilityWhy,
    }).valid,
    onlyIKnowDetail: extractNumericClaims(draft.body).totalClaims > 0 || draft.storyId !== null,
    stayAndAnswerTwoHours: windows.length > 0,
  };
}

function resolveEffectiveReply(draftReply: string, splitReply: string | null): string {
  const trimmed = draftReply.trim();
  if (splitReply === null) {
    return trimmed;
  }
  return trimmed.length > 0 && !trimmed.includes(splitReply)
    ? `${trimmed}\n${splitReply}`
    : splitReply;
}

function useGateSpacingPreview(
  availabilityWindows: readonly AvailabilityWindow[],
  existingScheduledMs: readonly number[],
  nowMs: number,
  selectedSlotIso: string,
) {
  const slotOptions = useMemo(
    () => buildAvailabilitySlotOptions(availabilityWindows, nowMs),
    [availabilityWindows, nowMs],
  );
  const selectedSlot = slotOptions.find((s) => s.iso === selectedSlotIso) ?? slotOptions[0];
  const spacingPreview = useMemo(
    () =>
      evaluateSelfCompetitionSpacing(
        selectedSlot === undefined
          ? [...existingScheduledMs]
          : [...existingScheduledMs, selectedSlot.timestampMs],
      ),
    [existingScheduledMs, selectedSlot],
  );
  const slotSelectItems = useMemo<SelectOption[]>(
    () => slotOptions.map((opt) => ({ value: opt.iso, label: opt.label })),
    [slotOptions],
  );
  const activeSlotScore =
    selectedSlot === undefined
      ? 100
      : (spacingPreview.slots.findLast((s) => s.publishedAtMs === selectedSlot.timestampMs)
          ?.effectiveScorePercent ?? 100);
  return {
    slotSelectItems,
    selectedSlot,
    activeSlotScore,
  };
}

function scoreGateFromChecks(
  checks: GateChecksState,
  sendabilityValid: boolean,
  readAloud: boolean,
) {
  return evaluatePublishGate({
    strangerUnderstands: checks.strangerLegible,
    stopForFirstLine: checks.stopForLineOne,
    clearSenderAndRecipient: checks.clearSendability && sendabilityValid,
    onlyIKnowDetail: checks.onlyIKnowDetail,
    canStayAndAnswer: checks.stayAndAnswerTwoHours,
    readAloudConfirmed: readAloud,
  });
}

export function useGateEvaluation(
  draft: StudioDraftState,
  availabilityWindows: readonly AvailabilityWindow[],
  existingScheduledMs: readonly number[],
  nowMs: number,
  checks: GateChecksState,
  readAloud: boolean,
  selectedSlotIso: string,
) {
  const spacing = useGateSpacingPreview(
    availabilityWindows,
    existingScheduledMs,
    nowMs,
    selectedSlotIso,
  );
  const linkSplit = useMemo(() => splitExternalLinks(draft.body), [draft.body]);
  const effectiveMainBody = linkSplit.hasLinks ? linkSplit.mainPost : draft.body.trim();
  const effectiveReplyText = resolveEffectiveReply(draft.replyText, linkSplit.replyText);
  const sendability = useMemo(
    () => validateSendability({ recipient: draft.sendabilityWho, reason: draft.sendabilityWhy }),
    [draft.sendabilityWho, draft.sendabilityWhy],
  );
  const numericQa = useMemo(() => extractNumericClaims(effectiveMainBody), [effectiveMainBody]);
  const gateEval = useMemo(
    () => scoreGateFromChecks(checks, sendability.valid, readAloud),
    [checks, readAloud, sendability.valid],
  );
  const canShipOrQueue =
    gateEval.gatePassed &&
    readAloud &&
    sendability.valid &&
    (!numericQa.requiresVerification || draft.numericQaVerified) &&
    effectiveMainBody.length > 0;
  return {
    ...spacing,
    linkSplit,
    effectiveMainBody,
    effectiveReplyText,
    sendability,
    numericQa,
    gateEval,
    canShipOrQueue,
  };
}

export function useGateToggleHandlers(
  setChecks: React.Dispatch<React.SetStateAction<GateChecksState>>,
  setReadAloud: (v: boolean) => void,
  onPatchDraft: (patch: Partial<StudioDraftState>) => void,
) {
  return {
    onToggleStranger: useCallback(
      (c: CheckedState) => {
        setChecks((p) => ({ ...p, strangerLegible: c === true }));
      },
      [setChecks],
    ),
    onToggleStop: useCallback(
      (c: CheckedState) => {
        setChecks((p) => ({ ...p, stopForLineOne: c === true }));
      },
      [setChecks],
    ),
    onToggleSendable: useCallback(
      (c: CheckedState) => {
        setChecks((p) => ({ ...p, clearSendability: c === true }));
      },
      [setChecks],
    ),
    onToggleOnlyI: useCallback(
      (c: CheckedState) => {
        setChecks((p) => ({ ...p, onlyIKnowDetail: c === true }));
      },
      [setChecks],
    ),
    onToggleStay: useCallback(
      (c: CheckedState) => {
        setChecks((p) => ({ ...p, stayAndAnswerTwoHours: c === true }));
      },
      [setChecks],
    ),
    onToggleReadAloud: useCallback(
      (c: CheckedState) => {
        setReadAloud(c === true);
      },
      [setReadAloud],
    ),
    onToggleNumericQa: useCallback(
      (c: CheckedState) => {
        onPatchDraft({ numericQaVerified: c === true });
      },
      [onPatchDraft],
    ),
  };
}

export interface GateOutcomeCopy {
  readonly mainBody: string;
  readonly replyText: string;
  readonly isSplitLink: boolean;
}

export function useGateOutcomeState() {
  const [publishResult, setPublishResult] = useState<PublishPostResponseDto | null>(null);
  const [queueResult, setQueueResult] = useState<QueuePostResponseDto | null>(null);
  const [outcomeCopy, setOutcomeCopy] = useState<GateOutcomeCopy | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<"main" | "reply" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onPublishSuccess = useCallback((res: PublishPostResponseDto, copy: GateOutcomeCopy) => {
    setErrorMessage(null);
    setQueueResult(null);
    setOutcomeCopy(copy);
    setPublishResult(res);
  }, []);
  const onQueueSuccess = useCallback((res: QueuePostResponseDto, copy: GateOutcomeCopy) => {
    setErrorMessage(null);
    setPublishResult(null);
    setOutcomeCopy(copy);
    setQueueResult(res);
  }, []);
  return {
    publishResult,
    queueResult,
    outcomeCopy,
    copiedLabel,
    setCopiedLabel,
    errorMessage,
    setErrorMessage,
    onPublishSuccess,
    onQueueSuccess,
  };
}

export function useGateCopyHandlers(
  effectiveMainBody: string,
  effectiveReplyText: string,
  setCopiedLabel: (v: "main" | "reply" | null) => void,
) {
  return {
    onCopyMain: useCallback(() => {
      void (async () => {
        if (await copyTextToClipboard(effectiveMainBody)) {
          setCopiedLabel("main");
        }
      })();
    }, [effectiveMainBody, setCopiedLabel]),
    onCopyReply: useCallback(() => {
      if (effectiveReplyText.length > 0) {
        void (async () => {
          if (await copyTextToClipboard(effectiveReplyText)) {
            setCopiedLabel("reply");
          }
        })();
      }
    }, [effectiveReplyText, setCopiedLabel]),
  };
}
