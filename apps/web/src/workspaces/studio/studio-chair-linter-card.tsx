import {
  type ChairPostKind,
  TURN_THE_CHAIR_EXAMPLES,
  detectChairDirection,
} from "@x-guru/core/rules/writing";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { SparkleAgentIcon } from "../../components/icons";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY, PORCELAIN_CARD } from "../../components/ui-styles";
import { buildChairFixPrompt, useAskAgent } from "../../lib";

function ChairMirrorButton({
  aboutMe,
  aboutYou,
  onApply,
}: {
  readonly aboutMe: string;
  readonly aboutYou: string;
  readonly onApply: (aboutYou: string) => void;
}) {
  const handleClick = useCallback(() => {
    onApply(aboutYou);
  }, [aboutYou, onApply]);
  return (
    <li className="rounded-[4px] border border-[#cbd5e1] bg-white p-2 text-[11.5px]">
      <p className="text-[#475569] line-through">{aboutMe}</p>
      <p className="mt-0.5 font-semibold text-[#0f172a]">{aboutYou}</p>
      <Button
        className="mt-1.5 inline-flex items-center rounded-[4px] border border-[#1e5bff] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1e5bff] hover:bg-[#edf2ff]"
        onClick={handleClick}
      >
        Use Line 1
      </Button>
    </li>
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
  readonly showExamples: boolean;
  readonly onAskAgentFix: () => void;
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
          <Button
            className={BTN_PRIMARY}
            data-testid="chair-ask-agent-fix-btn"
            onClick={p.onAskAgentFix}
          >
            <SparkleAgentIcon className="h-3.5 w-3.5" />
            <span>Ask Agent to Fix</span>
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

interface ChairRewriterCardProps {
  readonly body: string;
  readonly postKind: ChairPostKind;
  readonly onApplyChairMirror: (exampleAboutYou: string) => void;
}

function ChairExamplesList({ onApply }: { readonly onApply: (v: string) => void }) {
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

export function ChairRewriterCard({ body, postKind, onApplyChairMirror }: ChairRewriterCardProps) {
  const { askAgent } = useAskAgent();
  const [showExamples, setShowExamples] = useState(false);
  const chair = useMemo(() => detectChairDirection(body, { postKind }), [body, postKind]);
  const onAskAgentFix = useCallback(() => {
    askAgent(
      buildChairFixPrompt(body, chair.firstPersonCount, chair.secondPersonCount, chair.suggestions),
    );
  }, [askAgent, body, chair.firstPersonCount, chair.secondPersonCount, chair.suggestions]);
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
          onAskAgentFix={onAskAgentFix}
          onToggleExamples={onToggleExamples}
          showExamples={showExamples}
        />
        {showExamples ? <ChairExamplesList onApply={onApplyChairMirror} /> : null}
      </div>
    </section>
  );
}
