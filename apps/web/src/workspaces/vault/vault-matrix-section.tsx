import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  CANDIDATE_SHAPES,
  POST_SHAPES,
  type PostShape,
  WINNING_SHAPE_SERIES_TARGET,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  PORCELAIN_CARD,
  ProgressBarField,
  SKELETON_ENAMEL,
} from "../../components/ui";
import {
  type MatrixResponseDto,
  type VaultLabPostDto,
  createScratchPost,
  fetchAllPosts,
  fetchTopicShapeMatrix,
  queryKeys,
} from "../../lib";
import { CoverageSummaryBox, MatrixGridTable, PatienceAnchorBox } from "./vault-matrix-table";

function resolvePostShape(raw: string): PostShape {
  return POST_SHAPES.find((shape) => shape === raw) ?? "list";
}

function winnerHeading(winner: MatrixResponseDto["winner"], shapeLabel: string): string {
  if (winner.status === "winner_found")
    return `Winner Found: ${shapeLabel} (${String(winner.matchCount)}/${String(winner.topPostsCount)})`;
  if (winner.status === "change_topics_keep_testing")
    return "14-Day Sprint Complete — Rotate Topics";
  return winner.status === "testing_in_progress"
    ? "2-Week Discovery Sprint In Progress"
    : "Waiting for 5+ Published Posts";
}

function summarizeSeriesSprints(
  posts: readonly VaultLabPostDto[],
  spawnedSeriesName: string | null,
): readonly { readonly name: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (
      post.status !== "archived" &&
      post.seriesName !== null &&
      post.seriesName.trim().length > 0
    ) {
      counts.set(post.seriesName, (counts.get(post.seriesName) ?? 0) + 1);
    }
  }
  if (spawnedSeriesName !== null && !counts.has(spawnedSeriesName)) {
    counts.set(spawnedSeriesName, 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count }));
}

function SeriesSprintProgressCard({
  sprints,
}: {
  readonly sprints: readonly { readonly name: string; readonly count: number }[];
}) {
  if (sprints.length === 0) return null;
  return (
    <section className={`${ENAMEL_CARD} space-y-3 p-5`} data-testid="series-sprint-progress-card">
      <h3 className="text-[14px] font-bold text-white">
        Active {String(WINNING_SHAPE_SERIES_TARGET)}-Post Series Sprint Progress (Ch 10)
      </h3>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sprints.map((sprint) => (
          <div
            key={sprint.name}
            className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5"
          >
            <ProgressBarField
              label={sprint.name}
              max={WINNING_SHAPE_SERIES_TARGET}
              surface="enamel"
              tone={sprint.count >= WINNING_SHAPE_SERIES_TARGET ? "green" : "cobalt"}
              value={sprint.count}
              valueText={`${String(sprint.count)} / ${String(WINNING_SHAPE_SERIES_TARGET)}`}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function SpawnStatusCallout({
  message,
  error,
}: {
  readonly message: string | null;
  readonly error: string | null;
}) {
  return (
    <>
      {message === null ? null : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#22b14c] bg-[#080e24] px-3.5 py-2 text-[12px] font-semibold text-[#7ede99]">
          <span>{message}</span>
          <Link className="inline-flex items-center gap-1 text-white underline" to="/studio">
            <span>Open Series Part 1 in Studio</span>
            <ArrowRightIcon className="h-3 w-3" />
          </Link>
        </div>
      )}
      {error === null ? null : (
        <output className="mt-2 block text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {error}
        </output>
      )}
    </>
  );
}

function winnerBorderClass(status: MatrixResponseDto["winner"]["status"]): string {
  if (status === "winner_found") return "border-[#22b14c]";
  return status === "change_topics_keep_testing" ? "border-[#ffc20e]" : "border-[#24345e]";
}

function WinnerBanner({
  data,
  onSpawnSeries,
  isSpawning,
  spawnMessage,
  spawnError,
}: {
  readonly data: MatrixResponseDto;
  readonly onSpawnSeries: (winningShape: string) => void;
  readonly isSpawning: boolean;
  readonly spawnMessage: string | null;
  readonly spawnError: string | null;
}) {
  const { winner } = data;
  const handleSpawn = useCallback(() => {
    if (winner.winningShape !== undefined) onSpawnSeries(winner.winningShape);
  }, [onSpawnSeries, winner.winningShape]);
  const shapeLabel =
    CANDIDATE_SHAPES.find((s) => s.id === winner.winningShape)?.label ??
    winner.winningShape ??
    "Winning shape";
  return (
    <section
      className={`rounded-[8px] border ${winnerBorderClass(winner.status)} bg-[#111b3e] p-5 text-[#f8fafc]`}
      data-testid="cover-topics-winner-banner"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[70ch] space-y-1">
          <h3 className="text-[15px] font-bold text-white">
            Cover-the-Topics Detector (&gt;=3/5) · {winnerHeading(winner, shapeLabel)}
          </h3>
          <p className="text-[13px] text-[#dbe4f5]">{winner.recommendation}</p>
        </div>
        {winner.status === "winner_found" ? (
          <Button className={BTN_PRIMARY} disabled={isSpawning} onClick={handleSpawn}>
            {isSpawning
              ? "Spawning…"
              : `Spawn ${String(WINNING_SHAPE_SERIES_TARGET)}-Post Series Sprint`}
          </Button>
        ) : null}
      </div>
      <SpawnStatusCallout error={spawnError} message={spawnMessage} />
    </section>
  );
}

function useSpawnSeriesMutation() {
  const queryClient = useQueryClient();
  const [spawnMessage, setSpawnMessage] = useState<string | null>(null);
  const [spawnedSeriesName, setSpawnedSeriesName] = useState<string | null>(null);
  const [spawnError, setSpawnError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (winningShape: string) => {
      const label = CANDIDATE_SHAPES.find((s) => s.id === winningShape)?.label ?? winningShape;
      return createScratchPost({
        kind: "original",
        shape: resolvePostShape(winningShape),
        seriesName: `${label} · 20-Post Sprint`,
        seriesPart: 1,
        body: `Part 1/20 (${label}): write one concrete post in this winning shape for a fresh topic.`,
      });
    },
    onSuccess: (res) => {
      const seriesLabel = res.post.seriesName ?? "Series";
      setSpawnedSeriesName(seriesLabel);
      setSpawnMessage(`Spawned 20-Post Series Sprint (${seriesLabel} · Part 1/20 saved).`);
      setSpawnError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.postsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.postsPublished });
    },
    onError: (err) => {
      setSpawnError(err instanceof Error ? err.message : "Could not spawn series sprint.");
    },
  });
  const onSpawnSeries = useCallback(
    (shape: string) => {
      mutation.mutate(shape);
    },
    [mutation],
  );
  return {
    spawnMessage,
    spawnedSeriesName,
    spawnError,
    isSpawning: mutation.isPending,
    onSpawnSeries,
  };
}

function MatrixErrorState({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] p-4 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load 3×10 Discovery Matrix.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

function useMatrixSectionData(posts: readonly VaultLabPostDto[]) {
  const [daysTestingInput, setDaysTestingInput] = useState("7");
  const daysTesting = Math.max(0, Math.min(365, Math.floor(Number(daysTestingInput) || 0)));
  const matrixQuery = useQuery({
    queryKey: [...queryKeys.matrix, daysTesting] as const,
    queryFn: () => fetchTopicShapeMatrix(daysTesting),
    staleTime: 15_000,
  });
  const allPostsQuery = useQuery({
    queryKey: queryKeys.postsAll,
    queryFn: fetchAllPosts,
    staleTime: 15_000,
  });
  const spawn = useSpawnSeriesMutation();
  const seriesPosts = allPostsQuery.data?.posts ?? posts;
  const seriesSprints = useMemo(
    () => summarizeSeriesSprints(seriesPosts, spawn.spawnedSeriesName),
    [seriesPosts, spawn.spawnedSeriesName],
  );
  const onRetry = useCallback(() => void matrixQuery.refetch(), [matrixQuery]);
  return {
    daysTestingInput,
    setDaysTestingInput,
    daysTesting,
    matrixQuery,
    spawn,
    seriesSprints,
    onRetry,
  };
}

export function VaultMatrixSection({ posts }: { readonly posts: readonly VaultLabPostDto[] }) {
  const s = useMatrixSectionData(posts);
  if (s.matrixQuery.isLoading) {
    return (
      <div className={`${ENAMEL_CARD} space-y-3 p-5`}>
        <div className={`h-6 w-64 ${SKELETON_ENAMEL}`} />
        <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
      </div>
    );
  }
  if (s.matrixQuery.isError || s.matrixQuery.data === undefined) {
    return <MatrixErrorState onRetry={s.onRetry} />;
  }
  return (
    <div className="space-y-5">
      <WinnerBanner
        data={s.matrixQuery.data}
        isSpawning={s.spawn.isSpawning}
        onSpawnSeries={s.spawn.onSpawnSeries}
        spawnError={s.spawn.spawnError}
        spawnMessage={s.spawn.spawnMessage}
      />
      <SeriesSprintProgressCard sprints={s.seriesSprints} />
      <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <PatienceAnchorBox
            daysTesting={s.daysTesting}
            daysTestingInput={s.daysTestingInput}
            onDaysChange={s.setDaysTestingInput}
          />
          <CoverageSummaryBox data={s.matrixQuery.data} />
        </div>
        <MatrixGridTable data={s.matrixQuery.data} />
      </section>
    </div>
  );
}
