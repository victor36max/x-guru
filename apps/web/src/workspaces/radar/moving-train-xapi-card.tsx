import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useState } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, ENAMEL_CARD } from "../../components/ui";
import {
  type MovingTrainXApiItemDto,
  type XApiCallEstimateDto,
  estimateMovingTrainsSync,
  queryKeys,
  syncMovingTrains,
} from "../../lib";

function LiveTrainRow({
  item,
  onSelect,
}: {
  readonly item: MovingTrainXApiItemDto;
  readonly onSelect: (item: MovingTrainXApiItemDto) => void;
}) {
  const handleSelect = useCallback(() => {
    onSelect(item);
  }, [item, onSelect]);

  return (
    <li
      className="flex flex-wrap items-start justify-between gap-3 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3"
      data-agent-item={`quote_candidate:${item.id}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="tnum rounded-full border border-[#22b14c] px-2 py-0.5 text-[#86efac]">
            {String(item.ageMinutes)}m old
          </span>
          <span className="tnum text-[#dbe4f5]">{String(item.impressions)} views</span>
          <span className="tnum text-[#94a3b8]">{String(item.replies)} replies</span>
        </div>
        <p className="line-clamp-2 text-[13px] leading-[1.45] text-[#f8fafc]">{item.text}</p>
      </div>
      <Button className={BTN_SECONDARY} onClick={handleSelect}>
        Load into Coach
      </Button>
    </li>
  );
}

function useMovingTrainRadar(defaultTopic: string) {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState(
    defaultTopic.trim().length > 0 ? defaultTopic : "startup OR building",
  );
  const [estimate, setEstimate] = useState<XApiCallEstimateDto | null>(null);
  const [trains, setTrains] = useState<readonly MovingTrainXApiItemDto[]>([]);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [radarNote, setRadarNote] = useState<string | null>(null);
  const estimateMutation = useMutation({
    mutationFn: () => estimateMovingTrainsSync(searchQuery.trim() || "building", 20),
    onSuccess: (res) => {
      setEstimate(res);
      setRadarError(res.blockedReason);
    },
    onError: (err) => {
      setRadarError(err instanceof Error ? err.message : "Could not estimate X API call.");
    },
  });
  const syncMutation = useMutation({
    mutationFn: () => syncMovingTrains(searchQuery.trim() || "building", 20),
    onSuccess: (res) => {
      if (!res.ok) {
        setRadarError(res.error ?? "Moving-train fetch blocked.");
        return;
      }
      const found = res.data ?? [];
      setTrains(found);
      setRadarError(null);
      setRadarNote(
        `Loaded ${String(found.length)} climbing post${found.length === 1 ? "" : "s"} <2h old (${res.mode} mode). Posts >2h old ("stations") were rejected automatically.`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
    },
    onError: (err) => {
      setRadarError(err instanceof Error ? err.message : "Could not fetch climbing trains.");
    },
  });
  return {
    searchQuery,
    setSearchQuery,
    estimate,
    trains,
    radarError,
    setRadarError,
    radarNote,
    estimateMutation,
    syncMutation,
  };
}

function RadarStatusMessages({
  estimate,
  radarError,
  radarNote,
}: {
  readonly estimate: XApiCallEstimateDto | null;
  readonly radarError: string | null;
  readonly radarNote: string | null;
}) {
  return (
    <>
      {estimate === null ? null : (
        <p
          className="tnum rounded-[6px] border border-[#1e5bff] bg-[#080e24] px-3 py-2 text-[12px] text-[#dbe4f5]"
          data-testid="moving-train-estimate"
        >
          Estimate: {String(estimate.billableCalls)} billable call ({String(estimate.billableUnits)}{" "}
          unit) · {String(estimate.cacheHits)} cache hit · {String(estimate.remainingBudget)} units
          remaining today.
        </p>
      )}
      {radarError === null ? null : (
        <p
          className="rounded-[6px] border border-[#e21d2d] bg-[#080e24] px-3 py-2 text-[12px] font-semibold text-[#fcc2c7]"
          role="alert"
        >
          {radarError}
        </p>
      )}
      {radarNote === null ? null : (
        <p className="text-[12px] text-[#86efac]" data-testid="moving-train-sync-note">
          {radarNote}
        </p>
      )}
    </>
  );
}

function RadarSearchControls({
  searchQuery,
  onQueryChange,
  estimatePending,
  syncPending,
  onPreview,
  onFetch,
}: {
  readonly searchQuery: string;
  readonly onQueryChange: (v: string) => void;
  readonly estimatePending: boolean;
  readonly syncPending: boolean;
  readonly onPreview: () => void;
  readonly onFetch: () => void;
}) {
  const queryEmpty = searchQuery.trim().length === 0;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="min-w-[220px] flex-1 space-y-1">
        <FieldLabel className="block text-[12px] font-semibold text-[#dbe4f5]">
          Topic Search Query
        </FieldLabel>
        <Input
          className="w-full rounded-[6px] border border-[#36497a] bg-[#080e24] px-3 py-2 text-[14px] text-[#f8fafc] placeholder:text-[#94a3b8] focus-visible:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-[#93c5fd]"
          onValueChange={onQueryChange}
          placeholder="e.g. startup OR sqlite OR remote work"
          value={searchQuery}
        />
      </Field>
      <Button
        className={BTN_SECONDARY}
        disabled={estimatePending || queryEmpty}
        onClick={onPreview}
      >
        {estimatePending ? "Estimating…" : "Preview 1-Call Estimate"}
      </Button>
      <Button className={BTN_PRIMARY} disabled={syncPending || queryEmpty} onClick={onFetch}>
        {syncPending ? "Fetching…" : "Fetch <2h Climbing Trains"}
      </Button>
    </div>
  );
}

function RadarCardHeader() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-[15px] font-bold text-[#f8fafc]">
          Live &lt;2h Climbing-Post Radar (Manual Sync)
        </h2>
        <p className="text-[12px] text-[#94a3b8]">
          Zero background polling. Preview the 1-call estimate first; posts older than 2 hours
          (&ldquo;stations&rdquo;) are rejected automatically.
        </p>
      </div>
      <span className="rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-1 text-[11px] font-semibold text-[#86efac]">
        Stations (&gt;2h) filtered out
      </span>
    </div>
  );
}

interface XApiRadarCardProps {
  readonly defaultTopic: string;
  readonly onSelectTrain: (item: MovingTrainXApiItemDto) => void;
}

export function XApiMovingTrainRadarCard({ defaultTopic, onSelectTrain }: XApiRadarCardProps) {
  const radar = useMovingTrainRadar(defaultTopic);
  const handlePreview = useCallback(() => {
    radar.setRadarError(null);
    radar.estimateMutation.mutate();
  }, [radar]);
  const handleFetch = useCallback(() => {
    radar.setRadarError(null);
    radar.syncMutation.mutate();
  }, [radar]);

  return (
    <section
      aria-label="Live moving-train radar"
      className={`${ENAMEL_CARD} space-y-3 p-4`}
      data-testid="moving-train-xapi-radar"
    >
      <RadarCardHeader />
      <RadarSearchControls
        estimatePending={radar.estimateMutation.isPending}
        onFetch={handleFetch}
        onPreview={handlePreview}
        onQueryChange={radar.setSearchQuery}
        searchQuery={radar.searchQuery}
        syncPending={radar.syncMutation.isPending}
      />
      <RadarStatusMessages
        estimate={radar.estimate}
        radarError={radar.radarError}
        radarNote={radar.radarNote}
      />
      {radar.trains.length > 0 ? (
        <ul className="space-y-2" data-testid="moving-train-results">
          {radar.trains.map((item) => (
            <LiveTrainRow key={item.id} item={item} onSelect={onSelectTrain} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
