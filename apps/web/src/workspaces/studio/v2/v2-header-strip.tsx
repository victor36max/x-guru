import { V2_EXECUTION_STEPS } from "@x-guru/core";
import { ENAMEL_CARD } from "../../../components/ui";
import type { useV2StudioController } from "./v2-hooks";

export function V2HeaderStrip({
  ctrl,
}: {
  readonly ctrl: ReturnType<typeof useV2StudioController>;
}) {
  const badgeColor =
    ctrl.countdown.statusTone === "green"
      ? "border-[#22b14c] text-[#86efac]"
      : ctrl.countdown.statusTone === "amber"
        ? "border-[#ffc20e] text-[#fde047]"
        : "border-[#e21d2d] text-[#fcc2c7]";
  return (
    <section className={`${ENAMEL_CARD} space-y-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-bold text-[#f8fafc]">
            V2 Same-Day Studio (Ch 11 · &gt;=5x Median Rule)
          </h2>
          <p className="text-[12px] text-[#94a3b8]">
            Rolling median:{" "}
            <span className="tnum font-bold text-white">{String(ctrl.rollingMedian)}</span> views ·
            Detected breakouts:{" "}
            <span className="tnum font-bold text-[#fde047]">{String(ctrl.breakouts.length)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span
            className={`tnum rounded-full border bg-[#080e24] px-3 py-1 text-[12px] font-bold ${badgeColor}`}
            data-testid="v2-elapsed-countdown"
          >
            {ctrl.countdown.elapsedLabel} · {ctrl.countdown.sameDayRemainingLabel}
          </span>
          <span className="tnum rounded-full border border-[#24345e] bg-[#080e24] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
            {ctrl.countdown.warmTtlRemainingLabel}
          </span>
        </div>
      </div>
      <ol className="grid gap-1.5 text-[12px] text-[#dbe4f5] sm:grid-cols-5">
        {V2_EXECUTION_STEPS.map((step, idx) => (
          <li key={step} className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-2.5 py-2">
            <span className="tnum font-bold text-[#ffc20e]">{String(idx + 1)}.</span> {step}
          </li>
        ))}
      </ol>
    </section>
  );
}
