import {
  RESURRECTION_MAX_TRIES,
  TEN_LINE_MANIFESTO,
  type ResurrectionEvaluation,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ChevronDownIcon,
  SparkleAgentIcon,
} from "../../components/ui";
import type { VaultLabPostDto } from "../../lib";

export function ResurrectionRowActions({
  postId,
  blocked,
  onAskHook,
  onVerbatim,
  onNewHook,
}: {
  readonly postId: string;
  readonly blocked: boolean;
  readonly onAskHook: () => void;
  readonly onVerbatim: () => void;
  readonly onNewHook: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        aria-label={`Ask Agent for a fresh first line for ${postId}`}
        className={BTN_PRIMARY}
        data-testid={`resurrection-ask-agent-${postId}`}
        onClick={onAskHook}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent for a fresh first line</span>
      </Button>
      <Button
        aria-label={`Queue verbatim retry for ${postId}`}
        className={BTN_PORCELAIN_SECONDARY}
        disabled={blocked}
        onClick={onVerbatim}
      >
        Verbatim Retry
      </Button>
      <Button
        aria-label={`Queue new hook retry for ${postId}`}
        className={BTN_PORCELAIN_SECONDARY}
        disabled={blocked}
        onClick={onNewHook}
      >
        New-Hook Retry
      </Button>
    </div>
  );
}

export function ManifestoAccordion() {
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

export function useResurrectionRowHandlers(
  post: VaultLabPostDto,
  evaluation: ResurrectionEvaluation | undefined,
  isPending: boolean,
  onRetry: (post: VaultLabPostDto, mode: "verbatim" | "new_hook") => void,
  onAskFreshHook: (post: VaultLabPostDto, attemptNumber: number) => void,
) {
  const retriesUsed = post.retryCount ?? evaluation?.retriesUsed ?? 0;
  const attemptNumber =
    evaluation?.attemptNumber ?? Math.min(RESURRECTION_MAX_TRIES, retriesUsed + 1);
  const blocked =
    isPending ||
    evaluation?.isCoolingDown === true ||
    evaluation?.reason === "max_tries_exhausted" ||
    retriesUsed >= RESURRECTION_MAX_TRIES;
  const handleVerbatim = useCallback(() => {
    onRetry(post, "verbatim");
  }, [onRetry, post]);
  const handleNewHook = useCallback(() => {
    onRetry(post, "new_hook");
  }, [onRetry, post]);
  const handleAskHook = useCallback(() => {
    onAskFreshHook(post, attemptNumber);
  }, [attemptNumber, onAskFreshHook, post]);
  return { blocked, handleVerbatim, handleNewHook, handleAskHook };
}
