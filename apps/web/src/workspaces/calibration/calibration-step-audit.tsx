import { type StrangerAuditSummary, auditStrangerPosts } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import { ArrowRightIcon, SparkleAgentIcon } from "../../components/icons";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY, PORCELAIN_CARD } from "../../components/ui-styles";
import { buildCalibrationAuditAgentPrompt, useAskAgent } from "../../lib";

function AuditSummaryTiles({ audit }: { readonly audit: StrangerAuditSummary }) {
  const strangerPct = Math.round(audit.strangerRatio * 100);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Audited Posts
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#0f172a]">{String(audit.total)}</p>
      </div>
      <div className="rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#125c28] uppercase">
          S · Stranger
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#125c28]" data-testid="sf-s-count">
          {String(audit.strangerCount)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#b31623] uppercase">
          F · Insider
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#b31623]" data-testid="sf-f-count">
          {String(audit.friendCount)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Stranger Ratio
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#0f172a]">{String(strangerPct)}%</p>
      </div>
    </div>
  );
}

function AuditResultsList({ audit }: { readonly audit: StrangerAuditSummary }) {
  if (audit.results.length === 0) {
    return (
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] leading-[1.55] text-[#475569]">
        <p className="font-bold text-[#0f172a]">Starting fresh with 0 imported posts</p>
        <p className="mt-1">
          Every Day 1 post will pass the Insider Opener Linter in Studio before shipping (banning
          openers like &ldquo;Excited to share&rdquo; or &ldquo;Big news&rdquo;).
        </p>
      </div>
    );
  }
  return (
    <ul className="space-y-2.5" data-testid="sf-audit-list">
      {audit.results.map((result, idx) => (
        <li
          key={`${result.firstLine}-${String(idx)}`}
          className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="max-w-[70ch] text-[14px] font-semibold text-[#0f172a]">
              {result.firstLine}
            </p>
            <span
              className={
                result.grade === "S"
                  ? "shrink-0 rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[12px] font-bold text-[#125c28]"
                  : "shrink-0 rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[12px] font-bold text-[#b31623]"
              }
            >
              {result.grade === "S" ? "S · Stranger" : "F · Insider"}
            </span>
          </div>
          {result.insiderSignals.length === 0 ? null : (
            <p className="mt-1.5 text-[12px] font-medium text-[#b31623]">
              Fix: {result.insiderSignals.join(" · ")}
            </p>
          )}
          {result.strangerSignals.length === 0 ? null : (
            <p className="mt-1 text-[12px] text-[#125c28]">
              Strengths: {result.strangerSignals.join(" · ")}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export interface CalibrationStepAuditProps {
  readonly posts: readonly string[];
  readonly onBack: () => void;
  readonly onNext: () => void;
}

function AuditHeader({ onAskAuditAgent }: { readonly onAskAuditAgent: () => void }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Step 2 · Instant S vs. F Stranger Audit (Ch 1)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Cold-reader test (&ldquo;phone in one hand, sandwich in the other&rdquo;): every post is
          graded Stranger-legible (S) or Insider/Friend-only (F).
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="calibration-audit-ask-agent-btn"
        onClick={onAskAuditAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent</span>
      </Button>
    </div>
  );
}

export function CalibrationStepAudit({ posts, onBack, onNext }: CalibrationStepAuditProps) {
  const { askAgent } = useAskAgent();
  const audit = useMemo(() => auditStrangerPosts(posts), [posts]);
  const handleAskAuditAgent = useCallback(() => {
    askAgent(
      buildCalibrationAuditAgentPrompt({
        total: audit.total,
        strangerCount: audit.strangerCount,
        friendCount: audit.friendCount,
        samplePosts: posts.slice(0, 5),
      }),
    );
  }, [askAgent, audit.friendCount, audit.strangerCount, audit.total, posts]);

  return (
    <section className={PORCELAIN_CARD}>
      <AuditHeader onAskAuditAgent={handleAskAuditAgent} />
      <div className="space-y-4 p-5">
        <AuditSummaryTiles audit={audit} />
        <AuditResultsList audit={audit} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onBack}>
          Back to Import
        </Button>
        <Button className={BTN_PRIMARY} onClick={onNext}>
          <span>Continue to Profile Match &amp; Plan</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </section>
  );
}
