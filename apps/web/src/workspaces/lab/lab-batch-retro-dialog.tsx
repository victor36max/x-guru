import { useMutation } from "@tanstack/react-query";
import type { BatchOfThirtyCohort } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CloseIcon,
} from "../../components/ui";
import { type ContextPromptResponseDto, runReadingNumbersPrompt } from "../../lib";

function ignoreError(): null {
  return null;
}

function BatchRetroStatsGrid({ batch }: { readonly batch: BatchOfThirtyCohort }) {
  const quietPct = Math.round(batch.quietRate * 100);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3">
        <p className="text-[11px] font-semibold text-[#94a3b8] uppercase">Posts</p>
        <p className="tnum mt-1 text-[18px] font-bold text-white">{String(batch.postCount)} / 30</p>
      </div>
      <div className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3">
        <p className="text-[11px] font-semibold text-[#94a3b8] uppercase">Median Views</p>
        <p className="tnum mt-1 text-[18px] font-bold text-white">
          {String(Math.round(batch.medianViews))}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3">
        <p className="text-[11px] font-semibold text-[#94a3b8] uppercase">Quiet (&lt;5K)</p>
        <p className="tnum mt-1 text-[18px] font-bold text-[#dbe4f5]">{String(quietPct)}%</p>
      </div>
      <div className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3">
        <p className="text-[11px] font-semibold text-[#94a3b8] uppercase">&gt;=5x Outliers</p>
        <p className="tnum mt-1 text-[18px] font-bold text-[#7ede99]">
          {String(batch.outliers.length)}
        </p>
      </div>
    </div>
  );
}

function BatchOutliersBox({ batch }: { readonly batch: BatchOfThirtyCohort }) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-4">
      <h4 className="text-[13px] font-bold text-white">Batch Outliers (&gt;=5x Median)</h4>
      {batch.outliers.length === 0 ? (
        <p className="mt-1.5 text-[12px] text-[#94a3b8]">
          No &gt;=5x outliers recorded in this batch yet.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-[12px]">
          {batch.outliers.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-[4px] border border-[#24345e] bg-[#080e24] px-3 py-2"
            >
              <span className="tnum font-semibold text-[#f8fafc]">
                Post #{String(item.sequenceNumber)} · {String(item.views)} views
              </span>
              <span className="tnum font-bold text-[#7ede99]">
                {item.multiplier.toFixed(1)}x median
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function useReadingNumbersMutation() {
  const [promptRes, setPromptRes] = useState<ContextPromptResponseDto | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const promptMutation = useMutation({
    mutationFn: (executeWithByok: boolean) =>
      runReadingNumbersPrompt({ maxPosts: 100, executeWithByok }),
    onSuccess: (res, executeWithByok) => {
      setPromptRes(res);
      setErrorMessage(null);
      if (
        !executeWithByok &&
        typeof navigator !== "undefined" &&
        navigator.clipboard !== undefined
      ) {
        void navigator.clipboard.writeText(res.pack.promptText).catch(ignoreError);
      }
      setFeedback(
        executeWithByok
          ? "Ran Ch 16 Reading Your Numbers via BYOK."
          : "Generated & copied Ch 16 Reading Your Numbers prompt.",
      );
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not generate prompt.");
    },
  });
  const onCopyPrompt = useCallback(() => {
    promptMutation.mutate(false);
  }, [promptMutation]);
  const onRunByok = useCallback(() => {
    promptMutation.mutate(true);
  }, [promptMutation]);
  return {
    promptRes,
    feedback,
    errorMessage,
    isPending: promptMutation.isPending,
    onCopyPrompt,
    onRunByok,
  };
}

function ReadingNumbersPromptPanel({ hasByokConfigured }: { readonly hasByokConfigured: boolean }) {
  const m = useReadingNumbersMutation();
  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#24345e] bg-[#111b3e] p-4">
      <h4 className="text-[13px] font-bold text-white">Ch 16 Prompt #4 · Reading Your Numbers</h4>
      <p className="text-[12px] text-[#dbe4f5]">
        Injects your SQLite posts into Max&apos;s verbatim analyst prompt—zero robot posts or
        replies.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PRIMARY} disabled={m.isPending} onClick={m.onCopyPrompt}>
          {m.isPending ? "Building…" : "Generate & Copy Reading Your Numbers Prompt"}
        </Button>
        {hasByokConfigured ? (
          <Button className={BTN_SECONDARY} disabled={m.isPending} onClick={m.onRunByok}>
            Run via BYOK Analyst
          </Button>
        ) : null}
      </div>
      {m.feedback === null ? null : (
        <output className="block text-[12px] font-semibold text-[#7ede99]">{m.feedback}</output>
      )}
      {m.errorMessage === null ? null : (
        <output className="block text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {m.errorMessage}
        </output>
      )}
      {m.promptRes === null ? null : (
        <pre
          className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[11px] text-[#dbe4f5]"
          data-testid="reading-numbers-prompt-output"
        >
          {m.promptRes.completion?.ok === true && m.promptRes.completion.content !== undefined
            ? m.promptRes.completion.content
            : m.promptRes.pack.promptText}
        </pre>
      )}
    </div>
  );
}

export interface LabBatchRetroDialogProps {
  readonly batch: BatchOfThirtyCohort;
  readonly hasByokConfigured: boolean;
}

export function LabBatchRetroDialog({ batch, hasByokConfigured }: LabBatchRetroDialogProps) {
  return (
    <Dialog>
      <DialogTrigger className={BTN_PORCELAIN_SECONDARY}>
        Open Batch #{String(batch.batchNumber)} Retro
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="flex w-[min(92vw,680px)] flex-col rounded-[8px] border border-[#1e5bff] bg-[#080e24] text-[#f8fafc]">
        <div className="flex items-start justify-between gap-3 border-b border-[#24345e] px-5 py-4">
          <div>
            <DialogTitle className="text-[16px] font-bold text-white">
              Batch #{String(batch.batchNumber)} Outlier Retro (Posts #{String(batch.startSequence)}
              –{String(batch.endSequence)})
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-[12px] text-[#94a3b8]">
              Judge batches of 30, never single quiet posts.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label={`Close Batch ${String(batch.batchNumber)} Retro`}
            className={BTN_SECONDARY}
          >
            <CloseIcon className="h-4 w-4" />
          </DialogClose>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <BatchRetroStatsGrid batch={batch} />
          <BatchOutliersBox batch={batch} />
          <ReadingNumbersPromptPanel hasByokConfigured={hasByokConfigured} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
