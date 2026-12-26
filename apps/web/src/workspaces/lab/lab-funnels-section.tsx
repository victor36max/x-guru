import {
  type AccountStage,
  BENCHMARK_CONVERSION_GAP_MULTIPLIER,
  type DualEngineFunnelReport,
} from "@x-guru/core";
import { ENAMEL_CARD } from "../../components/ui";
import type { VaultLabPostDto } from "../../lib";
import { DistributionUtilityCard } from "./lab-distribution-card";
import { CoreFunnelRatiosCard } from "./lab-funnels-ratios";

function DualEngineBucketBox({
  title,
  accentClass,
  views,
  follows,
  postCount,
  followsPer1M,
}: {
  readonly title: string;
  readonly accentClass: string;
  readonly views: number;
  readonly follows: number;
  readonly postCount: number;
  readonly followsPer1M: number;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-4">
      <h3 className={`text-[13px] font-bold ${accentClass}`}>{title}</h3>
      <p className="tnum mt-2 text-[22px] font-bold text-white">
        {String(views)} views · {String(follows)} follows
      </p>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">
        {String(postCount)} posts · {String(Math.round(followsPer1M))} follows / 1M
      </p>
    </div>
  );
}

function SpikeAlertsCallout({
  alerts,
}: {
  readonly alerts: DualEngineFunnelReport["spikeLowConversionAlerts"];
}) {
  if (alerts.length === 0) return null;
  return (
    <div className="space-y-2 rounded-[6px] border border-[#ffc20e] bg-[#080e24] p-3.5 text-[12px] text-[#fde07a]">
      <p className="font-bold">Spike-with-Low-Conversion Alert ({String(alerts.length)})</p>
      {alerts.map((alert) => (
        <p key={alert.id}>{alert.alertMessage}</p>
      ))}
    </div>
  );
}

function DualEngineFunnelCard({ dualEngine }: { readonly dualEngine: DualEngineFunnelReport }) {
  const { reachEngine, conversionEngine, conversionGapMultiplier, spikeLowConversionAlerts } =
    dualEngine;
  return (
    <section className={`${ENAMEL_CARD} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-white">
            Reach vs. Conversion Dual-Engine Funnel (Ch 7)
          </h2>
          <p className="mt-0.5 text-[12px] text-[#94a3b8]">
            Reach brings strangers; 4-line intros convert (~
            {String(Math.round(BENCHMARK_CONVERSION_GAP_MULTIPLIER))}x benchmark gap).
          </p>
        </div>
        {conversionGapMultiplier === undefined ? null : (
          <span className="tnum rounded-full border border-[#22b14c] bg-[#080e24] px-3 py-1 text-[12px] font-bold text-[#7ede99]">
            Your Gap: {conversionGapMultiplier.toFixed(1)}x
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DualEngineBucketBox
          accentClass="text-[#80a4ff]"
          follows={reachEngine.totalFollowsGained}
          followsPer1M={reachEngine.followsPer1M}
          postCount={reachEngine.postCount}
          title="Reach Engine (Originals, Charts, Lists)"
          views={reachEngine.totalViews}
        />
        <DualEngineBucketBox
          accentClass="text-[#7ede99]"
          follows={conversionEngine.totalFollowsGained}
          followsPer1M={conversionEngine.followsPer1M}
          postCount={conversionEngine.postCount}
          title="Conversion Engine (4-Line Intros & Milestones)"
          views={conversionEngine.totalViews}
        />
      </div>
      <SpikeAlertsCallout alerts={spikeLowConversionAlerts} />
    </section>
  );
}

export function LabFunnelsSection({
  dualEngine,
  posts,
  stage,
}: {
  readonly dualEngine: DualEngineFunnelReport;
  readonly posts: readonly VaultLabPostDto[];
  readonly stage: AccountStage;
}) {
  return (
    <div className="space-y-5">
      <DistributionUtilityCard posts={posts} />
      <DualEngineFunnelCard dualEngine={dualEngine} />
      <CoreFunnelRatiosCard posts={posts} stage={stage} />
    </div>
  );
}
