import {
  type AvailabilityWindow,
  checkDishwasherClarity,
  classifyStrangerPost,
  validateSendability,
} from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import {
  type PostDto,
  type PublishPostResponseDto,
  type QueuePostResponseDto,
  publishPost,
  queryKeys,
  queuePostSpacing,
  submitPostGate,
} from "../../lib";
import {
  type GateOutcomeCopy,
  buildInitialGateChecks,
  useGateCopyHandlers,
  useGateEvaluation,
  useGateOutcomeState,
  useGateToggleHandlers,
} from "./studio-gate-eval";
import type { GateChecksState } from "./studio-gate-sections";
import { type StudioDraftState, extractFirstTwoLines, replaceFirstLine } from "./studio-state";

export interface UseGateControllerInput {
  readonly draft: StudioDraftState;
  readonly availabilityWindows: readonly AvailabilityWindow[];
  readonly existingScheduledMs: readonly number[];
  readonly nowMs: number;
  readonly onPatchDraft: (patch: Partial<StudioDraftState>) => void;
  readonly onEnsurePostSaved: (override?: Partial<StudioDraftState>) => Promise<PostDto>;
  readonly onPublishedOrQueued: () => void;
}

async function persistAndRunGate(
  input: UseGateControllerInput,
  evalState: ReturnType<typeof useGateEvaluation>,
  checks: GateChecksState,
  readAloud: boolean,
) {
  const saved = await input.onEnsurePostSaved({
    body: evalState.effectiveMainBody,
    replyText: evalState.effectiveReplyText,
    replyIsSplitLink: evalState.linkSplit.hasLinks || input.draft.replyIsSplitLink,
  });
  return {
    saved,
    gateRes: await submitPostGate(saved.id, {
      strangerLegible: checks.strangerLegible,
      stopForLineOne: checks.stopForLineOne,
      clearSendability: checks.clearSendability && evalState.sendability.valid,
      onlyIKnowDetail: checks.onlyIKnowDetail,
      stayAndAnswerTwoHours: checks.stayAndAnswerTwoHours,
      readAloudConfirmed: readAloud,
    }),
  };
}

function snapshotGateCopy(
  input: UseGateControllerInput,
  evalState: ReturnType<typeof useGateEvaluation>,
): GateOutcomeCopy {
  return {
    mainBody: evalState.effectiveMainBody,
    replyText: evalState.effectiveReplyText,
    isSplitLink: evalState.linkSplit.hasLinks || input.draft.replyIsSplitLink,
  };
}

function useShipMutation(
  input: UseGateControllerInput,
  evalState: ReturnType<typeof useGateEvaluation>,
  checks: GateChecksState,
  readAloud: boolean,
  onSuccess: (res: PublishPostResponseDto, copy: GateOutcomeCopy) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const copy = snapshotGateCopy(input, evalState);
      const { saved, gateRes } = await persistAndRunGate(input, evalState, checks, readAloud);
      if (gateRes.humanConfirmationToken === null) {
        throw new Error(gateRes.gateResult.message);
      }
      const res = await publishPost(saved.id, {
        gate_passed: true,
        read_aloud_confirmed: true,
        human_confirmation_token: gateRes.humanConfirmationToken,
        replyText: copy.replyText.length > 0 ? copy.replyText : null,
      });
      return { res, copy };
    },
    onSuccess: ({ res, copy }) => {
      onSuccess(res, copy);
      input.onPublishedOrQueued();
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not publish post.");
    },
  });
}

function useQueueMutation(
  input: UseGateControllerInput,
  evalState: ReturnType<typeof useGateEvaluation>,
  checks: GateChecksState,
  readAloud: boolean,
  onSuccess: (res: QueuePostResponseDto, copy: GateOutcomeCopy) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const scheduledFor = evalState.selectedSlot?.iso;
      if (scheduledFor === undefined) {
        throw new Error("Select a 2-hour availability window slot first.");
      }
      const copy = snapshotGateCopy(input, evalState);
      const { saved, gateRes } = await persistAndRunGate(input, evalState, checks, readAloud);
      if (!gateRes.post.gatePassed) {
        throw new Error(gateRes.gateResult.message);
      }
      return { res: await queuePostSpacing(saved.id, scheduledFor), copy };
    },
    onSuccess: ({ res, copy }) => {
      onSuccess(res, copy);
      input.onPublishedOrQueued();
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not queue post.");
    },
  });
}

function useGateSendabilityAndRewrite(
  input: UseGateControllerInput,
  line1Rewrite: string,
  setChecks: React.Dispatch<React.SetStateAction<GateChecksState>>,
) {
  return {
    onChangeWho: useCallback(
      (sendabilityWho: string) => {
        input.onPatchDraft({ sendabilityWho });
        if (
          validateSendability({ recipient: sendabilityWho, reason: input.draft.sendabilityWhy })
            .valid
        ) {
          setChecks((prev) => ({ ...prev, clearSendability: true }));
        }
      },
      [input, setChecks],
    ),
    onChangeWhy: useCallback(
      (sendabilityWhy: string) => {
        input.onPatchDraft({ sendabilityWhy });
        if (
          validateSendability({ recipient: input.draft.sendabilityWho, reason: sendabilityWhy })
            .valid
        ) {
          setChecks((prev) => ({ ...prev, clearSendability: true }));
        }
      },
      [input, setChecks],
    ),
    onApplyLine1Rewrite: useCallback(() => {
      const trimmed = line1Rewrite.trim();
      if (trimmed.length === 0) {
        return;
      }
      const nextBody = replaceFirstLine(input.draft.body, trimmed);
      input.onPatchDraft({ body: nextBody });
      const clearLine1 = checkDishwasherClarity(trimmed).passed;
      const strangerPass = classifyStrangerPost(nextBody).grade === "S";
      setChecks((prev) => ({
        ...prev,
        stopForLineOne: clearLine1 || prev.stopForLineOne,
        strangerLegible: strangerPass || prev.strangerLegible,
      }));
    }, [input, line1Rewrite, setChecks]),
  };
}

function useGateSubmissionActions(
  input: UseGateControllerInput,
  evalState: ReturnType<typeof useGateEvaluation>,
  checks: GateChecksState,
  readAloud: boolean,
  out: ReturnType<typeof useGateOutcomeState>,
  setSelectedSlotIso: (v: string) => void,
) {
  const ship = useShipMutation(
    input,
    evalState,
    checks,
    readAloud,
    out.onPublishSuccess,
    out.setErrorMessage,
  );
  const queue = useQueueMutation(
    input,
    evalState,
    checks,
    readAloud,
    out.onQueueSuccess,
    out.setErrorMessage,
  );
  const onSelectSlot = useCallback(
    (v: string | null) => {
      if (v !== null) {
        setSelectedSlotIso(v);
      }
    },
    [setSelectedSlotIso],
  );
  const onShipClick = useCallback(() => {
    out.setErrorMessage(null);
    ship.mutate();
  }, [out, ship]);
  const onQueueClick = useCallback(() => {
    out.setErrorMessage(null);
    queue.mutate();
  }, [out, queue]);
  return {
    shipPending: ship.isPending,
    queuePending: queue.isPending,
    onSelectSlot,
    onShipClick,
    onQueueClick,
  };
}

export function useGateController(input: UseGateControllerInput) {
  const [checks, setChecks] = useState<GateChecksState>(() =>
    buildInitialGateChecks(input.draft, input.availabilityWindows),
  );
  const [readAloud, setReadAloud] = useState(false);
  const [line1Rewrite, setLine1Rewrite] = useState(
    () => extractFirstTwoLines(input.draft.body).line1,
  );
  const [selectedSlotIso, setSelectedSlotIso] = useState("");
  const out = useGateOutcomeState();
  const evalState = useGateEvaluation(
    input.draft,
    input.availabilityWindows,
    input.existingScheduledMs,
    input.nowMs,
    checks,
    readAloud,
    selectedSlotIso,
  );
  const submit = useGateSubmissionActions(
    input,
    evalState,
    checks,
    readAloud,
    out,
    setSelectedSlotIso,
  );
  const displayMainBody = out.outcomeCopy?.mainBody ?? evalState.effectiveMainBody;
  const displayReplyText = out.outcomeCopy?.replyText ?? evalState.effectiveReplyText;
  const displayIsSplitLink = out.outcomeCopy?.isSplitLink ?? evalState.linkSplit.hasLinks;

  return {
    checks,
    readAloud,
    line1Rewrite,
    setLine1Rewrite,
    evalState,
    displayMainBody,
    displayReplyText,
    displayIsSplitLink,
    publishResult: out.publishResult,
    queueResult: out.queueResult,
    copiedLabel: out.copiedLabel,
    errorMessage: out.errorMessage,
    ...submit,
    ...useGateToggleHandlers(setChecks, setReadAloud, input.onPatchDraft),
    ...useGateSendabilityAndRewrite(input, line1Rewrite, setChecks),
    ...useGateCopyHandlers(displayMainBody, displayReplyText, out.setCopiedLabel),
  };
}
