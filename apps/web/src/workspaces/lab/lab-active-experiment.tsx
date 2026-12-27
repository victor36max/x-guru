import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  ProgressBarField,
} from "../../components/ui";
import {
  type ExperimentDto,
  abortExperiment,
  completeExperiment,
  queryKeys,
  recordExperimentPost,
} from "../../lib";

function AbortExperimentDialog({
  isPending,
  onAbort,
}: {
  readonly isPending: boolean;
  readonly onAbort: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={BTN_DANGER_PORCELAIN}>Abort Experiment</AlertDialogTrigger>
      <AlertDialogBackdrop />
      <AlertDialogContent className="w-[min(92vw,440px)] rounded-[8px] border border-[#e21d2d] bg-[#080e24] p-5 text-[#f8fafc]">
        <AlertDialogTitle className="text-[16px] font-bold text-white">
          Abort active 10-post experiment?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-[13px] text-[#dbe4f5]">
          Unlocking early ends this single-variable test.
        </AlertDialogDescription>
        <div className="mt-4 flex justify-end gap-2">
          <AlertDialogClose className={BTN_PORCELAIN_SECONDARY}>Keep Locked</AlertDialogClose>
          <AlertDialogClose
            action={onAbort}
            className={BTN_DANGER_PORCELAIN}
            data-agent-confirm="Aborts the active 10-post single-variable repair experiment"
            disabled={isPending}
            value="confirm"
          >
            Confirm Abort Experiment
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function useExperimentMutations(
  experimentId: string,
  afterMedianInput: string,
  onDone: (msg: string, clearPostId?: boolean) => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const recordMutation = useMutation({
    mutationFn: (postId: string) => recordExperimentPost(experimentId, postId),
    onSuccess: (res) => {
      onDone(
        `Logged post (${String(res.experiment.postsCounted)} / ${String(res.experiment.targetPosts)}).`,
        true,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.experiments });
    },
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not record post.");
    },
  });
  const completeMutation = useMutation({
    mutationFn: () =>
      completeExperiment(
        experimentId,
        afterMedianInput.trim().length > 0 ? Number(afterMedianInput) : null,
      ),
    onSuccess: () => {
      onDone("Experiment completed and archived.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.experiments });
    },
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not complete experiment.");
    },
  });
  const abortMutation = useMutation({
    mutationFn: () => abortExperiment(experimentId),
    onSuccess: () => {
      onDone("Experiment aborted.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.experiments });
    },
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not abort experiment.");
    },
  });
  return { recordMutation, completeMutation, abortMutation };
}

function LogPostForm({
  disabled,
  postIdInput,
  setPostIdInput,
  isRecording,
  onLogPost,
}: {
  readonly disabled: boolean;
  readonly postIdInput: string;
  readonly setPostIdInput: (v: string) => void;
  readonly isRecording: boolean;
  readonly onLogPost: (e: SyntheticEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={onLogPost}>
      <Field className="min-w-[180px] flex-1 space-y-1" name="expPostId">
        <FieldLabel className="block text-[12px] font-semibold text-[#dbe4f5]">
          Count Post Toward Experiment
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={setPostIdInput}
          placeholder="Post ID or slug"
          value={postIdInput}
        />
      </Field>
      <Button className={BTN_PRIMARY} disabled={disabled} type="submit">
        {isRecording ? "Logging…" : "Log Post (+1)"}
      </Button>
    </form>
  );
}

function CloseExperimentControls({
  beforeMedian,
  afterMedianInput,
  setAfterMedianInput,
  isCompleting,
  isAborting,
  onComplete,
  onAbort,
}: {
  readonly beforeMedian: number | null;
  readonly afterMedianInput: string;
  readonly setAfterMedianInput: (v: string) => void;
  readonly isCompleting: boolean;
  readonly isAborting: boolean;
  readonly onComplete: () => void;
  readonly onAbort: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="w-36 space-y-1" name="expAfterMedian">
        <FieldLabel className="block text-[12px] font-semibold text-[#dbe4f5]">
          After Median Views
        </FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={setAfterMedianInput}
          placeholder={beforeMedian === null ? "e.g. 600" : `Before: ${String(beforeMedian)}`}
          type="number"
          value={afterMedianInput}
        />
      </Field>
      <Button className={BTN_PORCELAIN_SECONDARY} disabled={isCompleting} onClick={onComplete}>
        Complete Experiment
      </Button>
      <AbortExperimentDialog isPending={isAborting} onAbort={onAbort} />
    </div>
  );
}

function ActiveExperimentHeader({ experiment }: { readonly experiment: ExperimentDto }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="text-[15px] font-bold text-white">
          Active 1-Variable Experiment Lock ({experiment.repairRowKey.replaceAll("_", " ")})
        </h3>
        <p className="mt-0.5 text-[13px] text-[#dbe4f5]">
          Variable: <strong>{experiment.variableChanged}</strong> · {experiment.hypothesis}
        </p>
      </div>
      <span className="tnum rounded-full border border-[#1e5bff] bg-[#080e24] px-3 py-1 text-[12px] font-bold text-[#93c5fd]">
        {String(experiment.postsCounted)} / {String(experiment.targetPosts)} Posts
      </span>
    </div>
  );
}

function useActiveExperimentController(experimentId: string) {
  const [postIdInput, setPostIdInput] = useState("");
  const [afterMedianInput, setAfterMedianInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const onDone = useCallback((message: string, clearPostId?: boolean) => {
    if (clearPostId === true) setPostIdInput("");
    setErr(null);
    setMsg(message);
  }, []);
  const m = useExperimentMutations(experimentId, afterMedianInput, onDone, setErr);
  const onLogPost = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (postIdInput.trim().length === 0) {
        setErr("Enter a post ID or label first.");
        return;
      }
      m.recordMutation.mutate(postIdInput.trim());
    },
    [m.recordMutation, postIdInput],
  );
  const onComplete = useCallback(() => {
    m.completeMutation.mutate();
  }, [m.completeMutation]);
  const onAbort = useCallback(() => {
    m.abortMutation.mutate();
  }, [m.abortMutation]);
  return {
    postIdInput,
    setPostIdInput,
    afterMedianInput,
    setAfterMedianInput,
    msg,
    err,
    isRecording: m.recordMutation.isPending,
    isCompleting: m.completeMutation.isPending,
    isAborting: m.abortMutation.isPending,
    onLogPost,
    onComplete,
    onAbort,
  };
}

export function ActiveExperimentPanel({ experiment }: { readonly experiment: ExperimentDto }) {
  const c = useActiveExperimentController(experiment.id);
  return (
    <section
      className={`${ENAMEL_CARD} space-y-4 border-[#1e5bff] p-5`}
      data-agent-item={`experiment:${experiment.id}`}
      data-testid="active-experiment-lock"
    >
      <ActiveExperimentHeader experiment={experiment} />
      <ProgressBarField
        label="10-Post Single-Variable Lock"
        max={experiment.targetPosts}
        surface="enamel"
        tone={experiment.postsCounted >= experiment.targetPosts ? "green" : "cobalt"}
        value={experiment.postsCounted}
        valueText={`${String(experiment.postsCounted)} / ${String(experiment.targetPosts)}`}
      />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <LogPostForm
          disabled={c.isRecording || experiment.postsCounted >= experiment.targetPosts}
          isRecording={c.isRecording}
          onLogPost={c.onLogPost}
          postIdInput={c.postIdInput}
          setPostIdInput={c.setPostIdInput}
        />
        <CloseExperimentControls
          afterMedianInput={c.afterMedianInput}
          beforeMedian={experiment.beforeMedian}
          isAborting={c.isAborting}
          isCompleting={c.isCompleting}
          onAbort={c.onAbort}
          onComplete={c.onComplete}
          setAfterMedianInput={c.setAfterMedianInput}
        />
      </div>
      {c.err === null ? null : (
        <output className="block text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {c.err}
        </output>
      )}
      {c.msg === null ? null : (
        <output className="block text-[12px] font-semibold text-[#7ede99]">{c.msg}</output>
      )}
    </section>
  );
}
