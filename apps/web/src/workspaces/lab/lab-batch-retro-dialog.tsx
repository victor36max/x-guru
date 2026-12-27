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
  SparkleAgentIcon,
} from "../../components/ui";
import { buildBatchRetroAgentPrompt, useAskAgent } from "../../lib";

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

function BatchRetroAgentPanel({
  batch,
  onAnalyzeWithAgent,
}: {
  readonly batch: BatchOfThirtyCohort;
  readonly onAnalyzeWithAgent: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#24345e] bg-[#111b3e] p-4">
      <h4 className="text-[13px] font-bold text-white">Ch 16 Prompt #4 · Reading Your Numbers</h4>
      <p className="text-[12px] text-[#dbe4f5]">
        Run <code className="font-mono">/batch-coach</code> on Batch #{String(batch.batchNumber)}{" "}
        using your live SQLite cohort data. Compares top outliers against bottom posts and names
        uncertainties directly—zero robot posts or replies.
      </p>
      <Button
        className={BTN_PRIMARY}
        data-testid="batch-retro-ask-agent-btn"
        onClick={onAnalyzeWithAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Analyze Batch with Agent</span>
      </Button>
    </div>
  );
}

export interface LabBatchRetroDialogProps {
  readonly batch: BatchOfThirtyCohort;
}

function BatchRetroDialogHeader({ batch }: { readonly batch: BatchOfThirtyCohort }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#24345e] px-5 py-4">
      <div>
        <DialogTitle className="text-[16px] font-bold text-white">
          Batch #{String(batch.batchNumber)} Outlier Retro (Posts #{String(batch.startSequence)}–
          {String(batch.endSequence)})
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
  );
}

export function LabBatchRetroDialog({ batch }: LabBatchRetroDialogProps) {
  const { askAgent } = useAskAgent();
  const [open, setOpen] = useState(false);

  const handleAnalyzeWithAgent = useCallback(() => {
    setOpen(false);
    askAgent(
      buildBatchRetroAgentPrompt({
        batchNumber: batch.batchNumber,
        startSequence: batch.startSequence,
        endSequence: batch.endSequence,
        postCount: batch.postCount,
        medianViews: Math.round(batch.medianViews),
        outliersCount: batch.outliers.length,
      }),
    );
  }, [askAgent, batch]);

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger className={BTN_PORCELAIN_SECONDARY}>
        Open Batch #{String(batch.batchNumber)} Retro
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="flex w-[min(92vw,680px)] flex-col rounded-[8px] border border-[#1e5bff] bg-[#080e24] text-[#f8fafc]">
        <BatchRetroDialogHeader batch={batch} />
        <div className="space-y-4 overflow-y-auto p-5">
          <BatchRetroStatsGrid batch={batch} />
          <BatchOutliersBox batch={batch} />
          <BatchRetroAgentPanel batch={batch} onAnalyzeWithAgent={handleAnalyzeWithAgent} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
