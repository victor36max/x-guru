import {
  type AccountStage,
  CORE_FUNNEL_BENCHMARKS,
  type CoreFunnelRatiosResult,
  calculateCoreFunnelRatios,
} from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import { FIELD_LABEL_PORCELAIN, PORCELAIN_CARD, PORCELAIN_INPUT } from "../../components/ui";
import type { VaultLabPostDto } from "../../lib";

function summarizeFunnelDefaults(posts: readonly VaultLabPostDto[]) {
  let impressions = 0;
  let newFollowers = 0;
  let profileVisits = 0;
  let postsUnder5k = 0;
  let best: VaultLabPostDto | undefined;
  for (const p of posts) {
    impressions += p.views;
    newFollowers += p.followsAttributed;
    profileVisits += p.profileVisits;
    if (p.views < 5_000) postsUnder5k += 1;
    if (best === undefined || p.views > best.views) best = p;
  }
  return {
    impressions,
    newFollowers,
    profileVisits,
    bestPostViews: best?.views ?? 0,
    bestPostReplies: best?.replies ?? 0,
    bestPostFollowersGained: best?.followsAttributed ?? 0,
    postsUnder5k,
    totalPosts: posts.length,
  };
}

function RatioTile({
  title,
  value,
  note,
}: {
  readonly title: string;
  readonly value: string;
  readonly note: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <p className="text-[11px] font-semibold text-[#475569]">{title}</p>
      <p className="tnum mt-1 text-[20px] font-bold text-[#0f172a]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[#475569]">{note}</p>
    </div>
  );
}

function buildRatioTiles(ratios: CoreFunnelRatiosResult, isSmall: boolean) {
  const b = CORE_FUNNEL_BENCHMARKS.followsPer1MImpressions;
  return [
    {
      title: isSmall ? "1. Follows / 1K Impressions (Pre-1K)" : "1. Follows / 1M Impressions",
      value: isSmall
        ? ratios.followsPer1KImpressions.toFixed(2)
        : String(Math.round(ratios.followsPer1MImpressions)),
      note: `Benchmark: ${String(b.low)}–${String(b.high)} / 1M`,
    },
    {
      title: "2. Profile Visits / Impression",
      value: `${(ratios.profileVisitsPerImpression * 100).toFixed(3)}%`,
      note: "Benchmark: 0.07%",
    },
    {
      title: "3. Follows / Profile Visit",
      value: ratios.followsPerProfileVisit.toFixed(2),
      note: ratios.directInFeedFollowsDetected
        ? ">1.0 direct in-feed follows detected!"
        : "Benchmark: 1.6–2.0",
    },
    {
      title: "4. Replies / View (Best Post)",
      value: `${(ratios.repliesPerViewBestPost * 100).toFixed(2)}%`,
      note: "Benchmark: 0.55%",
    },
    {
      title: "5. Followers / View (Best Post)",
      value: `${(ratios.followersPerViewBestPost * 100).toFixed(2)}%`,
      note: "Benchmark: 1.50%",
    },
    {
      title: "6. Miss Rate (<5K Views)",
      value: `${(ratios.missRateUnder5K * 100).toFixed(0)}%`,
      note: "Benchmark: ~58% even on record days",
    },
  ];
}

function FunnelRatiosGrid({
  ratios,
  isSmall,
}: {
  readonly ratios: CoreFunnelRatiosResult;
  readonly isSmall: boolean;
}) {
  const tiles = buildRatioTiles(ratios, isSmall);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tiles.map((tile) => (
        <RatioTile key={tile.title} note={tile.note} title={tile.title} value={tile.value} />
      ))}
    </div>
  );
}

function FunnelOverrideInputs({
  impStr,
  folStr,
  visStr,
  onImp,
  onFol,
  onVis,
}: {
  readonly impStr: string;
  readonly folStr: string;
  readonly visStr: string;
  readonly onImp: (v: string) => void;
  readonly onFol: (v: string) => void;
  readonly onVis: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Field className="space-y-1" name="funnelImpressions">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Total Impressions</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={onImp}
          type="number"
          value={impStr}
        />
      </Field>
      <Field className="space-y-1" name="funnelNewFollowers">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>New Followers</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={onFol}
          type="number"
          value={folStr}
        />
      </Field>
      <Field className="space-y-1" name="funnelProfileVisits">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Profile Visits</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={onVis}
          type="number"
          value={visStr}
        />
      </Field>
    </div>
  );
}

interface FunnelOverrideState {
  readonly signature: string;
  readonly imp?: string;
  readonly fol?: string;
  readonly vis?: string;
}

function useFunnelOverrideInputs(defaults: ReturnType<typeof summarizeFunnelDefaults>) {
  const signature = `${String(defaults.totalPosts)}:${String(defaults.impressions)}:${String(defaults.newFollowers)}:${String(defaults.profileVisits)}`;
  const [overrides, setOverrides] = useState<FunnelOverrideState>({ signature });
  const active = overrides.signature === signature ? overrides : { signature };
  const impStr = active.imp ?? String(defaults.impressions);
  const folStr = active.fol ?? String(defaults.newFollowers);
  const visStr = active.vis ?? String(defaults.profileVisits);
  const onImp = useCallback(
    (v: string) => {
      setOverrides((prev) => ({
        ...(prev.signature === signature ? prev : { signature }),
        imp: v,
      }));
    },
    [signature],
  );
  const onFol = useCallback(
    (v: string) => {
      setOverrides((prev) => ({
        ...(prev.signature === signature ? prev : { signature }),
        fol: v,
      }));
    },
    [signature],
  );
  const onVis = useCallback(
    (v: string) => {
      setOverrides((prev) => ({
        ...(prev.signature === signature ? prev : { signature }),
        vis: v,
      }));
    },
    [signature],
  );
  return { impStr, folStr, visStr, onImp, onFol, onVis };
}

export function CoreFunnelRatiosCard({
  posts,
  stage,
}: {
  readonly posts: readonly VaultLabPostDto[];
  readonly stage: AccountStage;
}) {
  const defaults = useMemo(() => summarizeFunnelDefaults(posts), [posts]);
  const f = useFunnelOverrideInputs(defaults);
  const ratios = useMemo(
    () =>
      calculateCoreFunnelRatios({
        ...defaults,
        impressions: Number(f.impStr) || 0,
        newFollowers: Number(f.folStr) || 0,
        profileVisits: Number(f.visStr) || 0,
      }),
    [defaults, f.folStr, f.impStr, f.visStr],
  );
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          6 Core Funnel Ratios (Ch 26 Companion Guide)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Auto-seeded from SQLite posts; override totals offline.
        </p>
      </div>
      <FunnelOverrideInputs
        folStr={f.folStr}
        impStr={f.impStr}
        onFol={f.onFol}
        onImp={f.onImp}
        onVis={f.onVis}
        visStr={f.visStr}
      />
      <FunnelRatiosGrid isSmall={stage === "pre_1k"} ratios={ratios} />
    </section>
  );
}
