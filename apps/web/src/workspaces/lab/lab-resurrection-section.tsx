import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DAY_MS,
  RESURRECTION_MAX_TRIES,
  type ResurrectionEvaluation,
  selectResurrectionCandidates,
} from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import { FormStatusLine, PORCELAIN_CARD } from "../../components/ui";
import {
  type VaultLabPostDto,
  buildResurrectionHookPrompt,
  queryKeys,
  resurrectPost,
  useAskAgent,
} from "../../lib";
import {
  ManifestoAccordion,
  ResurrectionRowActions,
  useResurrectionRowHandlers,
} from "./lab-resurrection-parts";

function formatRetryBadge(
  evaluation: ResurrectionEvaluation | undefined,
  nowMs: number,
): { readonly label: string; readonly tone: "ready" | "cooldown" | "exhausted" | "upcoming" } {
  if (evaluation?.reason === "max_tries_exhausted") {
    return { label: "3/3 tries completed", tone: "exhausted" };
  }
  if (evaluation?.isCoolingDown === true) {
    const daysLeft = Math.max(1, Math.ceil((evaluation.cooldownEndsAtMs - nowMs) / DAY_MS));
    return { label: `7d cooldown · ${String(daysLeft)}d left`, tone: "cooldown" };
  }
  if (evaluation?.retryWindowStatus === "ready_now") {
    return { label: "Ready (7d retry window)", tone: "ready" };
  }
  if (evaluation?.retryWindowStatus === "overdue") {
    return { label: "Ready now (7d+ elapsed)", tone: "ready" };
  }
  return { label: "48h TTL expired · Queueable", tone: "upcoming" };
}

function ResurrectionRowMeta({
  post,
  evaluation,
  nowMs,
}: {
  readonly post: VaultLabPostDto;
  readonly evaluation: ResurrectionEvaluation | undefined;
  readonly nowMs: number;
}) {
  const retriesUsed = post.retryCount ?? evaluation?.retriesUsed ?? 0;
  const attemptNumber =
    evaluation?.attemptNumber ?? Math.min(RESURRECTION_MAX_TRIES, retriesUsed + 1);
  const badge = formatRetryBadge(evaluation, nowMs);
  const badgeCls =
    badge.tone === "cooldown"
      ? "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-bold text-[#92400e]"
      : badge.tone === "exhausted"
        ? "tnum rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
        : "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]";
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="tnum rounded-full border border-[#1e5bff] bg-[#eff4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#1548cc]"
          data-testid={`resurrection-attempt-${post.id}`}
        >
          Attempt {String(attemptNumber)}/{String(RESURRECTION_MAX_TRIES)}
        </span>
        <span className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
          {String(post.views)} views (&lt;2K)
        </span>
        <span className={badgeCls}>{badge.label}</span>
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
  nowMs,
  isPending,
  onRetry,
  onAskFreshHook,
}: {
  readonly post: VaultLabPostDto;
  readonly evaluation: ResurrectionEvaluation | undefined;
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onRetry: (post: VaultLabPostDto, mode: "verbatim" | "new_hook") => void;
  readonly onAskFreshHook: (post: VaultLabPostDto, attemptNumber: number) => void;
}) {
  const h = useResurrectionRowHandlers(post, evaluation, isPending, onRetry, onAskFreshHook);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <ResurrectionRowMeta evaluation={evaluation} nowMs={nowMs} post={post} />
      <ResurrectionRowActions
        blocked={h.blocked}
        onAskHook={h.handleAskHook}
        onNewHook={h.handleNewHook}
        onVerbatim={h.handleVerbatim}
        postId={post.id}
      />
    </li>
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
    }) => resurrectPost(post.id, { mode }),
    onSuccess: (res, vars) => {
      setSavedMsg(
        vars.mode === "verbatim"
          ? `Attempt ${String(res.attemptNumber)}/3 queued verbatim into Studio (7-day cooldown until ${res.nextRetryAt.slice(0, 10)}).`
          : `Attempt ${String(res.attemptNumber)}/3 queued with new-hook prompt into Studio (7-day cooldown until ${res.nextRetryAt.slice(0, 10)}).`,
      );
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.resurrection });
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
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
          Second-Chance Resurrection Queue · 3-Tries Rule (Ch 00 &amp; Ch 25)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Old posts drop from For You after 48h, but rewritten posts start fresh. Give every
          gate-passed idea <strong>3 tries (Attempt 1/3 -&gt; 2/3 -&gt; 3/3)</strong> spaced 7 days
          apart with a fresh first line.
        </p>
      </div>
      <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#0f172a]">
        {String(count)} candidate{count === 1 ? "" : "s"}
      </span>
    </div>
  );
}

function useResurrectionEvaluations(candidates: readonly VaultLabPostDto[], nowMs: number) {
  return useMemo(() => {
    const sel = selectResurrectionCandidates(
      candidates.map((p) => ({
        id: p.id,
        publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt),
        views: p.views,
        gatePassed: p.gatePassed,
        retryCount: p.retryCount ?? 0,
        nextRetryAtMs:
          p.nextRetryAt === null || p.nextRetryAt === undefined ? null : Date.parse(p.nextRetryAt),
      })),
      nowMs,
    );
    return new Map([...sel.eligible, ...sel.ineligible].map((ev) => [ev.postId, ev]));
  }, [candidates, nowMs]);
}

function ResurrectionCandidatesList({
  candidates,
  evalLookup,
  isPending,
  nowMs,
  onAskFreshHook,
  onRetry,
}: {
  readonly candidates: readonly VaultLabPostDto[];
  readonly evalLookup: ReadonlyMap<string, ResurrectionEvaluation>;
  readonly isPending: boolean;
  readonly nowMs: number;
  readonly onAskFreshHook: (post: VaultLabPostDto, attemptNumber: number) => void;
  readonly onRetry: (post: VaultLabPostDto, mode: "verbatim" | "new_hook") => void;
}) {
  if (candidates.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
        No 48h-expired &lt;2,000-view resurrection candidates yet.
      </p>
    );
  }
  return (
    <ul className="space-y-2.5" data-testid="resurrection-queue-list">
      {candidates.map((post) => (
        <ResurrectionRow
          key={post.id}
          evaluation={evalLookup.get(post.id)}
          isPending={isPending}
          nowMs={nowMs}
          onAskFreshHook={onAskFreshHook}
          onRetry={onRetry}
          post={post}
        />
      ))}
    </ul>
  );
}

export function LabResurrectionSection({
  candidates,
  nowMs,
}: {
  readonly candidates: readonly VaultLabPostDto[];
  readonly nowMs: number;
}) {
  const { askAgent } = useAskAgent();
  const r = useResurrectionRetry();
  const evalLookup = useResurrectionEvaluations(candidates, nowMs);
  const handleAskFreshHook = useCallback(
    (post: VaultLabPostDto, attemptNumber: number) => {
      askAgent(
        buildResurrectionHookPrompt({
          postId: post.id,
          body: post.body,
          views: post.views,
          attemptNumber,
        }),
      );
    },
    [askAgent],
  );
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <ResurrectionHeader count={candidates.length} />
      <ResurrectionCandidatesList
        candidates={candidates}
        evalLookup={evalLookup}
        isPending={r.isPending}
        nowMs={nowMs}
        onAskFreshHook={handleAskFreshHook}
        onRetry={r.onRetry}
      />
      <FormStatusLine
        errorMessage={r.errorMsg}
        idleMessage="Retries advance Attempt 1/3 -> 2/3 -> 3/3 with a 7-day cooldown and spawn a 24h scratchpad—never auto-posted."
        savedMessage={r.savedMsg}
      />
      <ManifestoAccordion />
    </section>
  );
}
