import { REPLY_CAP_HARD_LIMIT, type ReplyCapStatus, type ReplyPaceEvaluation } from "@x-guru/core";
import { ENAMEL_CARD, SKELETON_ENAMEL } from "../../components/ui";
import { type LiveAuditionItemDto, type LiveSnapshotDto, formatCountdownMs } from "../../lib";

export interface RadarGuardrailBarProps {
  readonly isLoading: boolean;
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly live: LiveSnapshotDto | undefined;
  readonly nowMs: number;
  readonly dailyTargetsDone: number;
  readonly weeklyRegularsDone: number;
}

function capToneClass(status: ReplyCapStatus): string {
  if (status === "friction") {
    return "border-[#e21d2d] text-[#fcc2c7]";
  }
  if (status === "amber") {
    return "border-[#ffc20e] text-[#ffe17d]";
  }
  return "border-[#24345e] text-[#f8fafc]";
}

function paceDotClass(status: ReplyPaceEvaluation["status"] | undefined): string {
  if (status === "burst") {
    return "bg-[#e21d2d]";
  }
  if (status === "too_fast") {
    return "bg-[#ffc20e]";
  }
  return "bg-[#22b14c]";
}

function paceLabel(pace: ReplyPaceEvaluation | undefined): string {
  if (pace === undefined) {
    return "Human pace";
  }
  if (pace.status === "burst") {
    return `Burst (${String(pace.repliesInWindow)} in 2m)`;
  }
  if (pace.status === "too_fast") {
    return `Wait ${String(Math.max(1, Math.ceil(pace.cooldownMs / 1000)))}s`;
  }
  return "Human pace";
}

function CapTile({
  dailyReplyCount,
  capStatus,
}: {
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
}) {
  const hint =
    capStatus === "friction"
      ? "80/80 cap reached — pause replies today"
      : capStatus === "amber"
        ? "Approaching 80/day shadowban line"
        : "Safe under 80/day shadowban line";
  return (
    <div className={`rounded-[6px] border bg-[#080e24] p-3 ${capToneClass(capStatus)}`}>
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        Daily Reply Cap
      </p>
      <p className="tnum mt-1 text-[22px] font-bold leading-[1.15]">
        {String(dailyReplyCount)} / {String(REPLY_CAP_HARD_LIMIT)}
      </p>
      <p className="mt-1 text-[12px] text-[#94a3b8]">{hint}</p>
    </div>
  );
}

function PaceTile({ pace }: { readonly pace: ReplyPaceEvaluation | undefined }) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        Reading Pace Guard
      </p>
      <div className="mt-1 flex items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${paceDotClass(pace?.status)}`}
        />
        <p className="tnum text-[18px] font-bold leading-[1.2] text-[#f8fafc]">{paceLabel(pace)}</p>
      </div>
      <p className="mt-1 text-[12px] text-[#94a3b8]">
        {pace?.message ?? "Read to the end before opening your mouth."}
      </p>
    </div>
  );
}

function AuditionTile({
  activeAudition,
  nowMs,
}: {
  readonly activeAudition: LiveAuditionItemDto | undefined;
  readonly nowMs: number;
}) {
  const remainingMs =
    activeAudition === undefined
      ? 0
      : Math.max(0, Date.parse(activeAudition.auditionEndsAt) - nowMs);
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        2-Hour Audition Window
      </p>
      <p className="tnum mt-1 text-[22px] font-bold leading-[1.15] text-[#f8fafc]">
        {activeAudition === undefined ? "Standby" : formatCountdownMs(remainingMs)}
      </p>
      <p className="tnum mt-1 truncate text-[12px] text-[#94a3b8]">
        {activeAudition === undefined
          ? "No original post <2h old right now"
          : `${String(activeAudition.views)}/200 views · stay & answer replies`}
      </p>
    </div>
  );
}

function CadenceTile({
  dailyTargetsDone,
  weeklyRegularsDone,
}: {
  readonly dailyTargetsDone: number;
  readonly weeklyRegularsDone: number;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        Ch 15 Cadence
      </p>
      <div className="mt-1 flex items-baseline gap-3">
        <span className="tnum text-[22px] font-bold leading-[1.15] text-[#f8fafc]">
          {String(dailyTargetsDone)}/5
        </span>
        <span className="text-[12px] text-[#94a3b8]">daily targets</span>
      </div>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">
        {String(weeklyRegularsDone)}/3 weekly zero-pitch regulars
      </p>
    </div>
  );
}

export function RadarGuardrailBar(p: RadarGuardrailBarProps) {
  if (p.isLoading) {
    return (
      <section aria-label="Radar guardrails loading" className={`${ENAMEL_CARD} p-4`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={`h-16 ${SKELETON_ENAMEL}`} />
          <div className={`h-16 ${SKELETON_ENAMEL}`} />
          <div className={`h-16 ${SKELETON_ENAMEL}`} />
          <div className={`h-16 ${SKELETON_ENAMEL}`} />
        </div>
      </section>
    );
  }
  return (
    <section
      aria-label="Radar & Rooms guardrails"
      className={`${ENAMEL_CARD} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4`}
      data-testid="radar-guardrail-bar"
    >
      <CapTile capStatus={p.capStatus} dailyReplyCount={p.dailyReplyCount} />
      <PaceTile pace={p.pace} />
      <AuditionTile activeAudition={p.live?.activeAuditions.at(0)} nowMs={p.nowMs} />
      <CadenceTile
        dailyTargetsDone={p.dailyTargetsDone}
        weeklyRegularsDone={p.weeklyRegularsDone}
      />
    </section>
  );
}
