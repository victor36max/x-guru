import { classifyStrangerPost } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import { BTN_PRIMARY, PORCELAIN_CARD, SparkleAgentIcon } from "../../components/ui";
import { buildStrangerFixPrompt, useAskAgent } from "../../lib";

function StrangerFindingsList({
  findings,
  onAskFix,
}: {
  readonly findings: readonly {
    readonly code: string;
    readonly match: string;
    readonly message: string;
    readonly suggestion: string;
  }[];
  readonly onAskFix: () => void;
}) {
  return (
    <>
      <ul className="space-y-1.5">
        {findings.map((finding) => (
          <li
            key={`${finding.code}-${finding.match}`}
            className="rounded-[4px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[#b31623]"
          >
            <p className="font-bold">{finding.message}</p>
            <p className="mt-0.5 text-[#0f172a]">{finding.suggestion}</p>
          </li>
        ))}
      </ul>
      <Button className={BTN_PRIMARY} data-testid="stranger-ask-agent-fix-btn" onClick={onAskFix}>
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent to Fix</span>
      </Button>
    </>
  );
}

function StrangerLowSignalNotice({
  signals,
  onAskFix,
}: {
  readonly signals: readonly string[];
  readonly onAskFix: () => void;
}) {
  return (
    <>
      <div className="rounded-[4px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[#b31623]">
        <p className="font-bold">Grade F · Lacks cold-reader concrete signals for a stranger.</p>
        <p className="mt-0.5 text-[#0f172a]">
          Add a concrete number/timeframe, speak directly to the reader (you/your), or anchor Line 1
          with an everyday human noun.
          {signals.length > 0 ? ` Detected: ${signals.join(" · ")}.` : ""}
        </p>
      </div>
      <Button className={BTN_PRIMARY} data-testid="stranger-ask-agent-fix-btn" onClick={onAskFix}>
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent to Fix</span>
      </Button>
    </>
  );
}

export function StrangerLinterCard({ body }: { readonly body: string }) {
  const { askAgent } = useAskAgent();
  const stranger = useMemo(() => classifyStrangerPost(body), [body]);
  const isEmpty = body.trim().length === 0;
  const badgeCls = isEmpty
    ? "rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
    : stranger.grade === "S"
      ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]"
      : "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]";
  const handleAskStrangerFix = useCallback(() => {
    const violations =
      stranger.lint.findings.length > 0
        ? stranger.lint.findings.map((f) => `${f.message} (${f.suggestion})`).join("; ")
        : "F · Insider — lacks cold-reader concrete signals (number/timeframe, you/your, or concrete human noun)";
    askAgent(buildStrangerFixPrompt(body, stranger.grade, violations));
  }, [askAgent, body, stranger.grade, stranger.lint.findings]);

  return (
    <section className={PORCELAIN_CARD} data-testid="linter-stranger-card">
      <div className="flex items-center justify-between gap-2 border-b border-[#cbd5e1] px-4 py-3">
        <h3 className="text-[14px] font-bold text-[#0f172a]">Insider Opener Linter (Ch 1)</h3>
        <span className={badgeCls}>
          {isEmpty ? "Waiting" : stranger.grade === "S" ? "S · Stranger" : "F · Insider"}
        </span>
      </div>
      <div className="space-y-2 p-4 text-[12px]">
        {isEmpty ? (
          <p className="text-[#475569]">
            Write Line 1 for a cold stranger holding a phone and a sandwich. Bans insider openers
            like &ldquo;Excited to share&rdquo; and undefined acronyms.
          </p>
        ) : stranger.lint.findings.length > 0 ? (
          <StrangerFindingsList findings={stranger.lint.findings} onAskFix={handleAskStrangerFix} />
        ) : stranger.grade === "F" ? (
          <StrangerLowSignalNotice
            onAskFix={handleAskStrangerFix}
            signals={stranger.strangerSignals}
          />
        ) : (
          <p className="font-semibold text-[#125c28]">
            Zero insider openers or undefined acronyms. {stranger.strangerSignals.join(" · ")}
          </p>
        )}
      </div>
    </section>
  );
}
