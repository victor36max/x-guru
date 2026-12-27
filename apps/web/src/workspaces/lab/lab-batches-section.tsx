import {
  type BatchOfThirtyCohort,
  type BinomialCurvePoint,
  calibrateHitRate,
  generateBinomialHitCurve,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import { useMemo } from "react";
import { WeeklyTopBookmarksCard } from "../../components/algorithm-guardrail-cards";
import { ENAMEL_CARD, PORCELAIN_CARD, ProgressBarField } from "../../components/ui";
import type { BatchesResponseDto, VaultLabPostDto } from "../../lib";
import { LabBatchRetroDialog } from "./lab-batch-retro-dialog";
import { LabSfAuditAndCsvGrid } from "./lab-sf-audit-section";

const SVG_W = 460;
const SVG_H = 160;
const PAD_X = 36;
const PAD_Y = 20;

function curvePointCoords(pt: BinomialCurvePoint): { readonly x: number; readonly y: number } {
  const x = PAD_X + (Math.min(100, pt.postsCount) / 100) * (SVG_W - PAD_X * 2);
  const y = SVG_H - PAD_Y - pt.probability * (SVG_H - PAD_Y * 2);
  return { x, y };
}

function CurvePointDot({ pt }: { readonly pt: BinomialCurvePoint }) {
  const { x, y } = curvePointCoords(pt);
  const showLabel = pt.postsCount === 10 || pt.postsCount === 30 || pt.postsCount === 100;
  const labelAnchor = pt.postsCount === 10 ? "end" : pt.postsCount === 100 ? "end" : "middle";
  const labelX = pt.postsCount === 10 ? x - 6 : x;
  const labelY = pt.postsCount === 10 ? Math.max(12, y - 10) : Math.max(12, y - 11);
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        fill={pt.postsCount === 30 ? "#22b14c" : "#f8fafc"}
        r={showLabel ? 4.5 : 3}
        stroke="#1e5bff"
        strokeWidth="2"
      />
      {showLabel ? (
        <text
          fill="#dbe4f5"
          fontSize="10"
          fontWeight="600"
          textAnchor={labelAnchor}
          x={labelX}
          y={labelY}
        >
          {`${String(pt.postsCount)}p: ${String(Math.round(pt.probability * 100))}%`}
        </text>
      ) : null}
    </g>
  );
}

function BinomialCurveSvg({ curve }: { readonly curve: readonly BinomialCurvePoint[] }) {
  const pts = curve
    .map((pt) => {
      const c = curvePointCoords(pt);
      return `${c.x.toFixed(1)},${c.y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <div className="mt-4 overflow-x-auto">
      <svg
        aria-label="Binomial probability of at least one 100K-view hit by post count"
        className="h-44 w-full max-w-[520px]"
        role="img"
        viewBox={`0 0 ${String(SVG_W)} ${String(SVG_H)}`}
      >
        <line
          stroke="#24345e"
          strokeWidth="1"
          x1={PAD_X}
          x2={SVG_W - PAD_X}
          y1={SVG_H - PAD_Y}
          y2={SVG_H - PAD_Y}
        />
        <line
          stroke="#24345e"
          strokeWidth="1"
          x1={PAD_X}
          x2={PAD_X}
          y1={PAD_Y}
          y2={SVG_H - PAD_Y}
        />
        <polyline
          fill="none"
          points={pts}
          stroke="#1e5bff"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />
        {curve.map((pt) => (
          <CurvePointDot key={pt.postsCount} pt={pt} />
        ))}
      </svg>
    </div>
  );
}

function BinomialHitCurveCard({
  posts,
  fallbackCurve,
}: {
  readonly posts: readonly VaultLabPostDto[];
  readonly fallbackCurve: readonly BinomialCurvePoint[];
}) {
  const calibrated = useMemo(() => calibrateHitRate(posts), [posts]);
  const curve = useMemo(
    () =>
      calibrated.usedFallback
        ? fallbackCurve
        : generateBinomialHitCurve(undefined, calibrated.hitRate),
    [calibrated.hitRate, calibrated.usedFallback, fallbackCurve],
  );
  return (
    <section className={`${ENAMEL_CARD} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-white">
            Binomial Hit-Probability Curve (Ch 2 · &gt;100K Views)
          </h3>
          <p className="mt-0.5 text-[12px] text-[#94a3b8]">
            {calibrated.usedFallback
              ? `Using Max's baseline hit rate (${(calibrated.hitRate * 100).toFixed(2)}% = 58/1,722 posts).`
              : `Calibrated from your ${String(calibrated.sampleSize)} posts (${String(calibrated.hitCount)} hits).`}
          </p>
        </div>
        <span className="tnum rounded-full border border-[#24345e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#dbe4f5]">
          10-&gt;29% · 30-&gt;64% · 100-&gt;97%
        </span>
      </div>
      <BinomialCurveSvg curve={curve} />
    </section>
  );
}

function BatchStatsRow({ batch }: { readonly batch: BatchOfThirtyCohort }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <div className="rounded-[4px] border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
        <p className="text-[11px] font-semibold text-[#475569]">Median Views</p>
        <p className="tnum text-[16px] font-bold text-[#0f172a]">
          {String(Math.round(batch.medianViews))}
        </p>
      </div>
      <div className="rounded-[4px] border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
        <p className="text-[11px] font-semibold text-[#475569]">Quiet (&lt;5K · ~70% normal)</p>
        <p className="tnum text-[16px] font-bold text-[#0f172a]">
          {String(Math.round(batch.quietRate * 100))}%
        </p>
      </div>
      <div className="rounded-[4px] border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
        <p className="text-[11px] font-semibold text-[#475569]">&gt;=5x Outliers</p>
        <p className="tnum text-[16px] font-bold text-[#1548cc]">{String(batch.outliers.length)}</p>
      </div>
      <div className="rounded-[4px] border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
        <p className="text-[11px] font-semibold text-[#475569]">&gt;100K / &gt;1M Hits</p>
        <p className="tnum text-[16px] font-bold text-[#125c28]">
          {String(batch.hits100kCount)} / {String(batch.hits1mCount)}
        </p>
      </div>
    </div>
  );
}

function BatchCard({ batch }: { readonly batch: BatchOfThirtyCohort }) {
  return (
    <article
      className="rounded-[6px] border border-[#cbd5e1] bg-white p-4"
      data-testid={`batch-card-${String(batch.batchNumber)}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[14px] font-bold text-[#0f172a]">
            Batch #{String(batch.batchNumber)} · Posts #{String(batch.startSequence)}–
            {String(batch.endSequence)}
          </h4>
          <p className="text-[12px] text-[#475569]">
            {batch.isComplete
              ? "Complete 30-post cohort ready for retro."
              : `${String(batch.remainingPosts)} post(s) remaining in this batch.`}
          </p>
        </div>
        <LabBatchRetroDialog batch={batch} />
      </div>
      <div className="mt-3">
        <ProgressBarField
          label={`Batch #${String(batch.batchNumber)} Progress`}
          max={30}
          tone={batch.isComplete ? "green" : "cobalt"}
          value={batch.postCount}
          valueText={`${String(batch.postCount)} / 30 posts`}
        />
      </div>
      <BatchStatsRow batch={batch} />
    </article>
  );
}

export function LabBatchesSection({
  batchesData,
  posts,
  nowMs,
}: {
  readonly batchesData: BatchesResponseDto;
  readonly posts: readonly VaultLabPostDto[];
  readonly nowMs: number;
}) {
  const topBookmarks = useMemo(
    () => batchesData.topBookmarks ?? selectWeeklyTopBookmarkedPosts(posts, nowMs),
    [batchesData.topBookmarks, nowMs, posts],
  );
  return (
    <div className="space-y-5">
      <WeeklyTopBookmarksCard topBookmarks={topBookmarks} workspace="lab" />
      <BinomialHitCurveCard fallbackCurve={batchesData.hitCurve} posts={posts} />
      <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
        <div className="border-b border-[#cbd5e1] pb-3.5">
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Batch-of-30 Containers (Ch 2 · {String(batchesData.totalPublished)} Published Posts)
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Single-post red/green vanity badges are hidden. Grade cohorts of 30 posts.
          </p>
        </div>
        {batchesData.batches.length === 0 ? (
          <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
            Batch #1 starts as soon as you publish your first post or import an X Analytics CSV
            below.
          </p>
        ) : (
          <div className="space-y-3">
            {batchesData.batches.map((batch) => (
              <BatchCard key={batch.batchNumber} batch={batch} />
            ))}
          </div>
        )}
      </section>
      <LabSfAuditAndCsvGrid posts={posts} />
    </div>
  );
}
