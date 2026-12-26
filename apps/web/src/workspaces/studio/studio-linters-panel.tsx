import {
  type ChairPostKind,
  TURN_THE_CHAIR_EXAMPLES,
  checkOffPillarOpinion,
  classifyStrangerPost,
  detectChairDirection,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, CopyIcon, PORCELAIN_CARD } from "../../components/ui";
import type { TopicPillarDto } from "../../lib";
import { FailureMuseumAndLinksCard } from "./studio-linters-extra";
import { copyTextToClipboard } from "./studio-state";

export interface StudioLintersPanelProps {
  readonly body: string;
  readonly postKind: ChairPostKind;
  readonly isBookmarkableList: boolean;
  readonly followerCount: number;
  readonly topics: readonly TopicPillarDto[];
  readonly onSplitLinksToReply: (mainPost: string, replyText: string) => void;
  readonly onApplyChairMirror: (exampleAboutYou: string) => void;
}

interface ChairMirrorProps {
  readonly aboutYou: string;
  readonly aboutMe: string;
  readonly onApply: (v: string) => void;
}

function ChairMirrorButton({ aboutYou, aboutMe, onApply }: ChairMirrorProps) {
  const handleClick = useCallback(() => {
    onApply(aboutYou);
  }, [aboutYou, onApply]);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px]">
      <div className="min-w-0 flex-1">
        <span className="text-[#475569] line-through">{aboutMe}</span>
        <span className="mx-1.5 text-[#475569]">&rarr;</span>
        <span className="font-semibold text-[#0f172a]">{aboutYou}</span>
      </div>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleClick}>
        Use Line 1
      </Button>
    </li>
  );
}

function StrangerLinterCard({ body }: { readonly body: string }) {
  const stranger = useMemo(() => classifyStrangerPost(body), [body]);
  const isEmpty = body.trim().length === 0;
  const badgeCls = isEmpty
    ? "rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
    : stranger.grade === "S"
      ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]"
      : "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-bold text-[#b31623]";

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
          <ul className="space-y-1.5">
            {stranger.lint.findings.map((finding) => (
              <li
                key={`${finding.code}-${finding.match}`}
                className="rounded-[4px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[#b31623]"
              >
                <p className="font-bold">{finding.message}</p>
                <p className="mt-0.5 text-[#0f172a]">{finding.suggestion}</p>
              </li>
            ))}
          </ul>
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

function ChairStatusBadge({
  exempt,
  needsTurn,
}: {
  readonly exempt: boolean;
  readonly needsTurn: boolean;
}) {
  const cls = exempt
    ? "shrink-0 whitespace-nowrap rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
    : needsTurn
      ? "shrink-0 whitespace-nowrap rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-bold text-[#92400e]"
      : "shrink-0 whitespace-nowrap rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]";
  return (
    <span className={cls}>
      {exempt ? "Exempt" : needsTurn ? "Flip to You/Your" : "Reader-Centered"}
    </span>
  );
}

interface ChairBodyProps {
  readonly body: string;
  readonly chair: ReturnType<typeof detectChairDirection>;
  readonly copiedPrompt: boolean;
  readonly showExamples: boolean;
  readonly onCopyPrompt: () => void;
  readonly onToggleExamples: () => void;
}

function ChairBodyContent(p: ChairBodyProps) {
  if (p.chair.exempt) {
    return <p className="text-[#475569]">{p.chair.exemptionReason}</p>;
  }
  if (p.chair.needsTurn) {
    return (
      <>
        <ul className="space-y-1 text-[#92400e]">
          {p.chair.suggestions.map((s) => (
            <li key={s} className="font-medium">
              {s}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopyPrompt}>
            <CopyIcon className="h-3.5 w-3.5" />
            <span>{p.copiedPrompt ? "Rewrite Prompt Copied" : "Copy Rewrite Prompt"}</span>
          </Button>
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onToggleExamples}>
            {p.showExamples ? "Hide Ch 7 Pairs" : "Show 6 Ch 7 Pairs"}
          </Button>
        </div>
      </>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[#475569]">
        {p.body.trim().length === 0
          ? "People share a post to say something about themselves — put you/your in Line 1."
          : `Reader framing looks solid (I/My: ${String(p.chair.firstPersonCount)}, You/Your: ${String(p.chair.secondPersonCount)}).`}
      </p>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onToggleExamples}>
        {p.showExamples ? "Hide Pairs" : "6 Examples"}
      </Button>
    </div>
  );
}

interface ChairRewriterProps {
  readonly body: string;
  readonly postKind: ChairPostKind;
  readonly onApplyChairMirror: (exampleAboutYou: string) => void;
}

function ChairExamplesList({ onApply }: { readonly onApply: (exampleAboutYou: string) => void }) {
  return (
    <ul className="space-y-1.5 pt-1">
      {TURN_THE_CHAIR_EXAMPLES.map((pair) => (
        <ChairMirrorButton
          key={pair.aboutMe}
          aboutMe={pair.aboutMe}
          aboutYou={pair.aboutYou}
          onApply={onApply}
        />
      ))}
    </ul>
  );
}

function ChairRewriterCard({ body, postKind, onApplyChairMirror }: ChairRewriterProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const chair = useMemo(() => detectChairDirection(body, { postKind }), [body, postKind]);

  const onCopyPrompt = useCallback(() => {
    if (chair.rewritePrompt !== null) {
      const prompt = chair.rewritePrompt;
      void (async () => {
        if (await copyTextToClipboard(prompt)) {
          setCopiedPrompt(true);
        }
      })();
    }
  }, [chair.rewritePrompt]);
  const onToggleExamples = useCallback(() => {
    setShowExamples((prev) => !prev);
  }, []);

  return (
    <section className={PORCELAIN_CARD} data-testid="linter-chair-card">
      <div className="flex items-center justify-between gap-2 border-b border-[#cbd5e1] px-4 py-3">
        <h3 className="text-[14px] font-bold text-[#0f172a]">
          Turn the Chair Around (I/My &rarr; You/Your)
        </h3>
        <ChairStatusBadge exempt={chair.exempt} needsTurn={chair.needsTurn} />
      </div>
      <div className="space-y-2.5 p-4 text-[12px]">
        <ChairBodyContent
          body={body}
          chair={chair}
          copiedPrompt={copiedPrompt}
          onCopyPrompt={onCopyPrompt}
          onToggleExamples={onToggleExamples}
          showExamples={showExamples}
        />
        {showExamples ? <ChairExamplesList onApply={onApplyChairMirror} /> : null}
      </div>
    </section>
  );
}

export function StudioLintersPanel(props: StudioLintersPanelProps) {
  return (
    <div className="space-y-4">
      <StrangerLinterCard body={props.body} />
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
