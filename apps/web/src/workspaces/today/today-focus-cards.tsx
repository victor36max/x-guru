import type { StageTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  PORCELAIN_CARD,
  SparkleAgentIcon,
} from "../../components/ui";
import { type AskAgentRequest, dispatchAgentUiCommand, useAskAgent } from "../../lib";
import { type FocusActionCardSpec, STAGE_FOCUS_CARDS } from "./today-focus-cards-data";

let navCounter = 0;

function FocusActionCard({
  card,
  onNavigate,
  onAskAgent,
}: {
  readonly card: FocusActionCardSpec;
  readonly onNavigate: (card: FocusActionCardSpec) => void;
  readonly onAskAgent: (req: AskAgentRequest) => void;
}) {
  const handleGo = useCallback(() => {
    onNavigate(card);
  }, [card, onNavigate]);
  const handleAsk = useCallback(() => {
    if (card.agentPrompt !== undefined) {
      onAskAgent(card.agentPrompt);
    }
  }, [card.agentPrompt, onAskAgent]);

  return (
    <article
      className={`${PORCELAIN_CARD} flex flex-col justify-between gap-4 p-4`}
      data-testid={`focus-card-${card.id}`}
    >
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="tnum inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0b1230] text-[11px] font-bold text-white">
            {card.stepNumber}
          </span>
          <h3 className="text-[15px] font-bold leading-[1.3] text-[#0f172a]">{card.title}</h3>
        </div>
        <p className="text-[13px] leading-[1.5] text-[#475569]">{card.description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button className={BTN_PRIMARY} onClick={handleGo}>
          <span>{card.ctaLabel}</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
        {card.agentPrompt === undefined ? null : (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleAsk}>
            <SparkleAgentIcon className="h-3.5 w-3.5 text-[#1e5bff]" />
            <span>Ask Agent</span>
          </Button>
        )}
      </div>
    </article>
  );
}

export function TodayFocusCards({ stageTier }: { readonly stageTier: StageTier }) {
  const { askAgent } = useAskAgent();
  const cards = STAGE_FOCUS_CARDS[stageTier];

  const handleNavigate = useCallback((card: FocusActionCardSpec) => {
    navCounter += 1;
    dispatchAgentUiCommand({
      commandId: `stage-focus-${card.id}-${String(navCounter)}`,
      action: "navigate",
      payload:
        card.tab === undefined ? { route: card.route } : { route: card.route, tab: card.tab },
      sessionId: null,
      issuedAt: new Date().toISOString(),
    });
  }, []);

  return (
    <section
      aria-label="Your Focus Right Now"
      className="space-y-3"
      data-testid="stage-focus-cards"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Your Focus Right Now</h2>
        <span className="tnum text-[12px] text-[#94a3b8]">
          {String(cards.length)} high-leverage priorities for this stage
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <FocusActionCard
            key={card.id}
            card={card}
            onAskAgent={askAgent}
            onNavigate={handleNavigate}
          />
        ))}
      </div>
    </section>
  );
}
