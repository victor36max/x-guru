import {
  CONTENT_SHAPES,
  type ContentShapeId,
  type RepurposePivotBrief,
  evaluateSelfQuoteTiming,
  generateOneToFivePivots,
} from "@x-guru/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { type PostDto, fetchSelfQuoteDuePosts, multiplyIdea, queryKeys } from "../../../lib";
import type { StudioDraftState } from "../studio-state";

export const SHAPE_OPTIONS = CONTENT_SHAPES.map((s) => ({ value: s.id, label: s.label }));

const DEFAULT_TITLE = "Why local SQLite beats cloud staging for solo builders";
const DEFAULT_IDEA =
  "Keeping one local WAL database eliminates 90% of deploy friction and surprise bills.";
const isContentShapeId = (v: string): v is ContentShapeId => CONTENT_SHAPES.some((s) => s.id === v);

function resolveInitialTitle(body: string): string {
  const first = body.split("\n")[0]?.trim() ?? "";
  return first.length > 0 ? first : DEFAULT_TITLE;
}

function mergeSelfQuoteCandidates(
  duePosts: readonly PostDto[],
  publishedPosts: readonly PostDto[],
  nowMs: number,
): readonly PostDto[] {
  const dueIds = new Set(duePosts.map((p) => p.id));
  const merged: PostDto[] = [...duePosts];
  for (const post of publishedPosts) {
    if (!dueIds.has(post.id)) {
      const pubMs = Date.parse(post.publishedAt ?? post.createdAt);
      if (!Number.isNaN(pubMs) && evaluateSelfQuoteTiming(pubMs, nowMs).recommended) {
        merged.push(post);
      }
    }
  }
  return merged;
}

function useMultiplierFields(currentDraftBody: string) {
  const [sourcePostId, setSourcePostId] = useState("__custom__");
  const [title, setTitle] = useState(() => resolveInitialTitle(currentDraftBody));
  const [coreIdea, setCoreIdea] = useState(() =>
    currentDraftBody.trim().length > 0 ? currentDraftBody.trim() : DEFAULT_IDEA,
  );
  const [currentPerson, setCurrentPerson] = useState("solo backend builders");
  const [currentShape, setCurrentShape] = useState<ContentShapeId>("list");
  const [bestComment, setBestComment] = useState("");
  const [pivots, setPivots] = useState<readonly RepurposePivotBrief[]>(() =>
    generateOneToFivePivots({
      title: DEFAULT_TITLE,
      coreIdea: DEFAULT_IDEA,
      currentPerson: "solo backend builders",
      currentShape: "list",
    }),
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  return {
    sourcePostId,
    setSourcePostId,
    title,
    setTitle,
    coreIdea,
    setCoreIdea,
    currentPerson,
    setCurrentPerson,
    currentShape,
    setCurrentShape,
    bestComment,
    setBestComment,
    pivots,
    setPivots,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
  };
}

function useMultiplierDraftHandlers(
  bestComment: string,
  sourcePostId: string,
  onLoadDerivative: (patch: Partial<StudioDraftState>, message: string) => void,
) {
  const handleDraftPivot = useCallback(
    (pivot: RepurposePivotBrief) => {
      const hasComment = bestComment.trim().length > 0 && pivot.kind === "answer_best_comment";
      const tail = hasComment
        ? `Reader disagreement: "${bestComment.trim()}"\n\nMy honest answer:`
        : "Write your human-authored Line 1 and concrete receipt here:";
      const scaffold = `[${pivot.label}]\n${pivot.prompt}\n\n${tail}`;
      onLoadDerivative(
        {
          kind: "original",
          parentPostId: sourcePostId === "__custom__" ? null : sourcePostId,
          body: scaffold,
          rawDraft: scaffold,
        },
        `Loaded "${pivot.label}" derivative brief into Composer — write the final words in your own voice.`,
      );
    },
    [bestComment, onLoadDerivative, sourcePostId],
  );
  const handleDraftSelfQuote = useCallback(
    (post: PostDto) => {
      const body = `A sharper version of what I posted on "${resolveInitialTitle(post.body)}":\n\nThe detail I left out last week:`;
      onLoadDerivative(
        { kind: "self_quote", parentPostId: post.id, body, rawDraft: body },
        "Loaded Day +4..+7 delayed self-quote draft into Composer.",
      );
    },
    [onLoadDerivative],
  );
  return { handleDraftPivot, handleDraftSelfQuote };
}

function useMultiplierSelectionHandlers(
  f: ReturnType<typeof useMultiplierFields>,
  publishedPosts: readonly PostDto[],
  runMultiply: () => void,
) {
  const handleSelectSource = useCallback(
    (next: string | null) => {
      if (next === null) {
        return;
      }
      f.setSourcePostId(next);
      const match = publishedPosts.find((p) => p.id === next);
      if (match !== undefined) {
        f.setTitle(resolveInitialTitle(match.body));
        f.setCoreIdea(match.body);
      }
    },
    [f, publishedPosts],
  );
  const handleShapeChange = useCallback(
    (next: string | null) => {
      if (next !== null && isContentShapeId(next)) {
        f.setCurrentShape(next);
      }
    },
    [f],
  );
  const handleGenerate = useCallback(() => {
    if (f.title.trim().length === 0 || f.coreIdea.trim().length === 0) {
      f.setErrorMessage("Enter both a Source Idea Title and Core Idea before multiplying.");
      return;
    }
    runMultiply();
  }, [f, runMultiply]);
  return { handleSelectSource, handleShapeChange, handleGenerate };
}

function useSelfQuoteDueCandidates(publishedPosts: readonly PostDto[], nowMs: number) {
  const selfQuoteDueQuery = useQuery({
    queryKey: queryKeys.selfQuoteDue,
    queryFn: fetchSelfQuoteDuePosts,
    staleTime: 30_000,
  });
  const { refetch } = selfQuoteDueQuery;
  const handleRetrySelfQuote = useCallback(() => {
    void refetch();
  }, [refetch]);
  const selfQuoteCandidates = useMemo(
    () => mergeSelfQuoteCandidates(selfQuoteDueQuery.data?.posts ?? [], publishedPosts, nowMs),
    [nowMs, publishedPosts, selfQuoteDueQuery.data?.posts],
  );
  return {
    selfQuoteCandidates,
    selfQuoteLoading: selfQuoteDueQuery.isLoading,
    selfQuoteError: selfQuoteDueQuery.isError,
    handleRetrySelfQuote,
  };
}

export function useMultiplierController(
  allPosts: readonly PostDto[],
  currentDraftBody: string,
  nowMs: number,
  onLoadDerivative: (patch: Partial<StudioDraftState>, message: string) => void,
) {
  const publishedPosts = useMemo(
    () => allPosts.filter((p) => p.status === "published"),
    [allPosts],
  );
  const selfQuote = useSelfQuoteDueCandidates(publishedPosts, nowMs);
  const f = useMultiplierFields(currentDraftBody);
  const multiplyMutation = useMutation({
    mutationFn: () =>
      multiplyIdea({
        sourcePostId: f.sourcePostId === "__custom__" ? undefined : f.sourcePostId,
        title: f.title.trim(),
        coreIdea: f.coreIdea.trim(),
        currentPerson: f.currentPerson.trim().length > 0 ? f.currentPerson.trim() : undefined,
        currentShape: f.currentShape,
        bestComment: f.bestComment.trim().length > 0 ? f.bestComment.trim() : undefined,
      }),
    onSuccess: (res) => {
      f.setPivots(res.pivots);
      f.setErrorMessage(null);
      f.setStatusMessage("Generated 5 human-writable derivative briefs from your core idea.");
    },
    onError: (err) => {
      f.setErrorMessage(err instanceof Error ? err.message : "Could not multiply idea.");
    },
  });
  const sel = useMultiplierSelectionHandlers(f, publishedPosts, multiplyMutation.mutate);
  const drafts = useMultiplierDraftHandlers(f.bestComment, f.sourcePostId, onLoadDerivative);
  return {
    publishedPosts,
    ...f,
    pending: multiplyMutation.isPending,
    ...selfQuote,
    ...sel,
    ...drafts,
  };
}
