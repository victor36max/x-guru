import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type ResurrectionEvaluation,
  TEN_LINE_MANIFESTO,
  selectResurrectionCandidates,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ChevronDownIcon,
  FormStatusLine,
  PORCELAIN_CARD,
} from "../../components/ui";
import { type VaultLabPostDto, createScratchPost, queryKeys } from "../../lib";

function formatRetryBadge(evaluation: ResurrectionEvaluation | undefined): string {
  if (evaluation?.retryWindowStatus === "ready_now") return "Ready (7–14d window)";
  if (evaluation?.retryWindowStatus === "overdue") return "Ready (14d+ window)";
  return "48h TTL expired · Queueable";
}

function ResurrectionRowMeta({
  post,
  evaluation,
}: {
  readonly post: VaultLabPostDto;
  readonly evaluation: ResurrectionEvaluation | undefined;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum rounded-full border border-[#1e5bff] bg-[#eff4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#1548cc]">
          {String(post.views)} views (&lt;2K)
        </span>
        <span className="rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
          {formatRetryBadge(evaluation)}
        </span>
      </div>
      <p className="max-w-[70ch] text-[13px] font-medium text-[#0f172a]">
        {post.body.split("\n")[0] ?? post.body}
      </p>
    </div>
  );
}

function ResurrectionRow({
  post,
  evaluation,
  isPending,
  onRetry,
}: {
  readonly post: VaultLabPostDto;
  readonly evaluation: ResurrectionEvaluation | undefined;
  readonly isPending: boolean;
  readonly onRetry: (post: VaultLabPostDto, mode: "verbatim" | "new_hook") => void;
}) {
  const handleVerbatim = useCallback(() => {
    onRetry(post, "verbatim");
  }, [onRetry, post]);
  const handleNewHook = useCallback(() => {
    onRetry(post, "new_hook");
  }, [onRetry, post]);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <ResurrectionRowMeta evaluation={evaluation} post={post} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-label={`Queue verbatim retry for ${post.id}`}
          className={BTN_PRIMARY}
          disabled={isPending}
          onClick={handleVerbatim}
        >
          Verbatim Retry
        </Button>
        <Button
          aria-label={`Queue new hook retry for ${post.id}`}
          className={BTN_PORCELAIN_SECONDARY}
          disabled={isPending}
          onClick={handleNewHook}
        >
          New-Hook Retry
        </Button>
      </div>
    </li>
  );
}

function ManifestoAccordion() {
  return (
    <Collapsible className="rounded-[6px] border border-[#cbd5e1] bg-white">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-[13px] font-bold text-[#0f172a]">
        <span>Ch 00 · The Whole Thing in Ten Lines (Operating Manifesto)</span>
        <ChevronDownIcon className="h-4 w-4 text-[#475569]" />
      </CollapsibleTrigger>
      <CollapsiblePanel className="border-t border-[#cbd5e1] px-4 py-3">
        <ol className="list-decimal space-y-1 pl-5 text-[12px] leading-[1.5] text-[#0f172a]">
          {TEN_LINE_MANIFESTO.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </CollapsiblePanel>
    </Collapsible>
  );
}

function useResurrectionRetry() {
  const queryClient = useQueryClient();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const retryMutation = useMutation({
    mutationFn: ({
      post,
      mode,
    }: {
      readonly post: VaultLabPostDto;
      readonly mode: "verbatim" | "new_hook";
    }) =>
      createScratchPost({
        kind: post.kind === "intro" ? "intro" : "original",
        shape: post.shape,
        topicPillarId: post.topicPillarId,
        parentPostId: post.id,
        body: mode === "verbatim" ? post.body : `[REWRITE LINE 1 HOOK]\n${post.body}`,
      }),
    onSuccess: (_res, vars) => {
      setSavedMsg(
        vars.mode === "verbatim"
          ? "Queued verbatim second-chance retry into Studio (24h scratchpad)."
          : "Queued new-hook second-chance retry into Studio (24h scratchpad).",
      );
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.resurrection });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Could not queue retry.");
    },
  });
  const onRetry = useCallback(
    (post: VaultLabPostDto, mode: "verbatim" | "new_hook") => {
      retryMutation.mutate({ post, mode });
    },
    [retryMutation],
  );
  return { savedMsg, errorMsg, isPending: retryMutation.isPending, onRetry };
}

function ResurrectionHeader({ count }: { readonly count: number }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#cbd5e1] pb-3.5">
      <div className="max-w-[70ch]">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Second-Chance Resurrection Queue (Ch 00 &amp; Ch 25)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Attempt #1 is not failure (1,868 -&gt; 176,602 views 9 days later). Gate-passed posts
          under 2,000 views after 48h TTL queue here.
        </p>
      </div>
      <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#0f172a]">
        {String(count)} candidate{count === 1 ? "" : "s"}
      </span>
    </div>
  );
}

export function LabResurrectionSection({
  candidates,
  nowMs,
}: {
  readonly candidates: readonly VaultLabPostDto[];
  readonly nowMs: number;
}) {
  const r = useResurrectionRetry();
  const evalLookup = useMemo(() => {
    const sel = selectResurrectionCandidates(
      candidates.map((p) => ({
        id: p.id,
        publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt),
        views: p.views,
        gatePassed: p.gatePassed,
      })),
      nowMs,
    );
    return new Map([...sel.eligible, ...sel.ineligible].map((ev) => [ev.postId, ev]));
  }, [candidates, nowMs]);

  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <ResurrectionHeader count={candidates.length} />
      {candidates.length === 0 ? (
        <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
          No 48h-expired &lt;2,000-view resurrection candidates yet.
        </p>
      ) : (
        <ul className="space-y-2.5" data-testid="resurrection-queue-list">
          {candidates.map((post) => (
            <ResurrectionRow
              key={post.id}
              evaluation={evalLookup.get(post.id)}
              isPending={r.isPending}
              onRetry={r.onRetry}
              post={post}
            />
          ))}
        </ul>
      )}
      <FormStatusLine
        errorMessage={r.errorMsg}
        idleMessage="Retries spawn a fresh 24h scratchpad—never auto-posted."
        savedMessage={r.savedMsg}
      />
      <ManifestoAccordion />
    </section>
  );
}
