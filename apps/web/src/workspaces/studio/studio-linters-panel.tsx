import {
  type AiSlopFinding,
  type ChairPostKind,
  checkOffPillarOpinion,
  classifyStrangerPost,
  detectAiSlop,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import { BTN_PRIMARY, PORCELAIN_CARD, SparkleAgentIcon } from "../../components/ui";
import {
  type TopicPillarDto,
  buildAiSlopFixPrompt,
  buildStrangerFixPrompt,
  useAskAgent,
} from "../../lib";
import { ChairRewriterCard } from "./studio-chair-linter-card";
import { FailureMuseumAndLinksCard } from "./studio-linters-extra";

export interface StudioLintersPanelProps {
  readonly body: string;
  readonly postKind: ChairPostKind;
  readonly isBookmarkableList: boolean;
  readonly followerCount: number;
  readonly topics: readonly TopicPillarDto[];
  readonly onSplitLinksToReply: (mainPost: string, replyText: string) => void;
  readonly onApplyChairMirror: (exampleAboutYou: string) => void;
}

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

function StrangerLinterCard({ body }: { readonly body: string }) {
  const { askAgent } = useAskAgent();
  const stranger = useMemo(() => classifyStrangerPost(body), [body]);
  const isEmpty = body.trim().length === 0;
  const badgeCls = isEmpty
    ? "rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
    : stranger.grade === "S"
      ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]"
      : "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]";
  const handleAskStrangerFix = useCallback(() => {
    const violations = stranger.lint.findings
      .map((f) => `${f.message} (${f.suggestion})`)
      .join("; ");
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
        ) : (
          <p className="font-semibold text-[#125c28]">
            Zero insider openers or undefined acronyms. {stranger.strangerSignals.join(" · ")}
          </p>
        )}
      </div>
    </section>
  );
}

interface OffPillarProps {
  readonly body: string;
  readonly topics: readonly TopicPillarDto[];
}

function OffPillarCard({ body, topics }: OffPillarProps) {
  const activePillars = useMemo(
    () => topics.filter((t) => t.isActive).map((t) => ({ label: t.label })),
    [topics],
  );
  const offPillar = useMemo(
    () => (body.trim().length === 0 ? null : checkOffPillarOpinion(body, activePillars)),
    [activePillars, body],
  );

  return (
    <section className={PORCELAIN_CARD} data-testid="linter-pillar-card">
      <div className="flex items-center justify-between gap-2 border-b border-[#cbd5e1] px-4 py-3">
        <h3 className="text-[14px] font-bold text-[#0f172a]">Off-Pillar Opinion Alert (Ch 6)</h3>
        <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
          {String(activePillars.length)}/3 pillars
        </span>
      </div>
      <div className="space-y-2 p-4 text-[12px]">
        {offPillar === null ? (
          <p className="text-[#475569]">
            {activePillars.length === 0
              ? "Lock your 3 topics in Vault (Money / Love / Can't Stop Arguing) to detect off-pillar opinion drift."
              : `Locked pillars: ${activePillars.map((p) => p.label).join(", ")}.`}
          </p>
        ) : offPillar.alert ? (
          <div
            className={
              offPillar.severity === "high"
                ? "rounded-[4px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 font-semibold text-[#b31623]"
                : "rounded-[4px] border border-[#b45309] bg-[#fffbeb] px-3 py-2 font-semibold text-[#92400e]"
            }
          >
            {offPillar.message}
          </div>
        ) : (
          <p className="font-semibold text-[#125c28]">
            {offPillar.message}
            {offPillar.matchedPillars.length > 0 ? ` (${offPillar.matchedPillars.join(", ")})` : ""}
          </p>
        )}
      </div>
    </section>
  );
}

function AiSlopFindingsList({
  findings,
  severity,
  onAskFix,
}: {
  readonly findings: readonly AiSlopFinding[];
  readonly severity: "clean" | "suspect" | "slop";
  readonly onAskFix: () => void;
}) {
  const itemCls =
    severity === "slop"
      ? "rounded-[4px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[#b31623]"
      : "rounded-[4px] border border-[#b45309] bg-[#fffbeb] px-3 py-2 text-[#92400e]";
  return (
    <>
      <ul className="space-y-1.5">
        {findings.map((finding) => (
          <li key={`${finding.code}-${finding.match}`} className={itemCls}>
            <p className="font-bold">{finding.message}</p>
          </li>
        ))}
      </ul>
      <Button className={BTN_PRIMARY} data-testid="ai-slop-ask-agent-fix-btn" onClick={onAskFix}>
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent to Fix</span>
      </Button>
    </>
  );
}

function getAiSlopBadge(
  isEmpty: boolean,
  severity: "clean" | "suspect" | "slop",
  score: number,
): { readonly cls: string; readonly label: string } {
  if (isEmpty) {
    return {
      cls: "tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]",
      label: "Waiting",
    };
  }
  if (severity === "slop") {
    return {
      cls: "tnum rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]",
      label: `Slop · ${String(score)}/100`,
    };
  }
  if (severity === "suspect") {
    return {
      cls: "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-bold text-[#92400e]",
      label: `Suspect · ${String(score)}/100`,
    };
  }
  return {
    cls: "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]",
    label: "Clean · 0/100",
  };
}

function AiSlopLinterCard({ body }: { readonly body: string }) {
  const { askAgent } = useAskAgent();
  const slop = useMemo(() => detectAiSlop(body), [body]);
  const isEmpty = body.trim().length === 0;
  const badge = getAiSlopBadge(isEmpty, slop.severity, slop.score);
  const handleAskSlopFix = useCallback(() => {
    askAgent(
      buildAiSlopFixPrompt(
        body,
        slop.severity,
        slop.score,
        slop.findings.map((f) => f.message),
      ),
    );
  }, [askAgent, body, slop.findings, slop.score, slop.severity]);

  return (
    <section className={PORCELAIN_CARD} data-testid="linter-ai-slop-card">
      <div className="flex items-center justify-between gap-2 border-b border-[#cbd5e1] px-4 py-3">
        <h3 className="text-[14px] font-bold text-[#0f172a]">AI-Slop Detector (Ch 9 · Ch 16)</h3>
        <span className={badge.cls}>{badge.label}</span>
      </div>
      <div className="space-y-2 p-4 text-[12px]">
        {isEmpty ? (
          <p className="text-[#475569]">
            Catches synthetic phrases (&ldquo;delve&rdquo;, &ldquo;game-changer&rdquo;), contrast
            templates (&ldquo;It&rsquo;s not just X — it&rsquo;s Y&rdquo;), excess em-dashes, and
            emoji bullet spam.
          </p>
        ) : slop.findings.length > 0 ? (
          <AiSlopFindingsList
            findings={slop.findings}
            onAskFix={handleAskSlopFix}
            severity={slop.severity}
          />
        ) : (
          <p className="font-semibold text-[#125c28]">
            Zero AI-slop phrases, contrast clichés, or synthetic rhythm detected.
          </p>
        )}
      </div>
    </section>
  );
}

export function StudioLintersPanel(props: StudioLintersPanelProps) {
  return (
    <div className="space-y-4">
      <StrangerLinterCard body={props.body} />
      <AiSlopLinterCard body={props.body} />
      <OffPillarCard body={props.body} topics={props.topics} />
      <ChairRewriterCard
        body={props.body}
        onApplyChairMirror={props.onApplyChairMirror}
        postKind={props.postKind}
      />
      <FailureMuseumAndLinksCard
        body={props.body}
        followerCount={props.followerCount}
        isBookmarkableList={props.isBookmarkableList}
        onSplitLinksToReply={props.onSplitLinksToReply}
      />
    </div>
  );
}
