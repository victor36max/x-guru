import {
  checkDishwasherClarity,
  checkHookPayoff,
  detectUnimpressedPersonMilestone,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { ENAMEL_CARD, PORCELAIN_CARD } from "../../components/ui";
import { formatHandle } from "../../lib";

interface FoldDeviceHeaderProps {
  readonly device: "ios" | "android";
  readonly onSelectIos: () => void;
  readonly onSelectAndroid: () => void;
}

function FoldDeviceHeader({ device, onSelectIos, onSelectAndroid }: FoldDeviceHeaderProps) {
  const activeBtn = "rounded-[4px] bg-[#1e5bff] px-2.5 py-1 text-[11px] font-bold text-white";
  const idleBtn =
    "rounded-[4px] border border-[#24345e] bg-[#080e24] px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8]";
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[#24345e] px-4 py-3">
      <h3 className="text-[14px] font-bold text-white">
        &ldquo;Show more&rdquo; Mobile Fold Preview
      </h3>
      <div className="flex items-center gap-1">
        <Button
          aria-pressed={device === "ios"}
          className={device === "ios" ? activeBtn : idleBtn}
          onClick={onSelectIos}
        >
          iOS (125ch)
        </Button>
        <Button
          aria-pressed={device === "android"}
          className={device === "android" ? activeBtn : idleBtn}
          onClick={onSelectAndroid}
        >
          Android (110ch)
        </Button>
      </div>
    </div>
  );
}

interface FoldPhoneScreenProps {
  readonly handle: string;
  readonly length: number;
  readonly foldLimit: number;
  readonly visible: string;
  readonly line2: string;
  readonly isFoldClipped: boolean;
}

function FoldPhoneScreen(p: FoldPhoneScreenProps) {
  return (
    <div className="mx-auto max-w-[330px] rounded-[8px] border border-[#24345e] bg-[#080e24] p-3.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-bold text-white">{formatHandle(p.handle)}</span>
        <span className="tnum text-[11px] text-[#94a3b8]">
          {String(p.length)} / {String(p.foldLimit)} chars
        </span>
      </div>
      <p className="mt-2 text-[14px] leading-[1.45] text-[#f8fafc]">
        {p.visible.length > 0
          ? p.visible
          : "Draft a first line to preview what a stranger sees above the fold."}
      </p>
      {p.line2.length > 0 && !p.isFoldClipped ? (
        <p className="mt-1.5 line-clamp-1 text-[13px] text-[#94a3b8]">{p.line2}</p>
      ) : null}
      <p className="mt-1.5 text-[12px] font-semibold text-[#60a5fa]">Show more</p>
    </div>
  );
}

interface MobileFoldProps {
  readonly activeLine1: string;
  readonly line2: string;
  readonly handle: string;
}

function MobileFoldPreviewCard({ activeLine1, line2, handle }: MobileFoldProps) {
  const [device, setDevice] = useState<"ios" | "android">("ios");
  const foldLimit = device === "ios" ? 125 : 110;
  const isFoldClipped = activeLine1.length > foldLimit;
  const visible = isFoldClipped ? `${activeLine1.slice(0, foldLimit - 1).trimEnd()}…` : activeLine1;
  const onSelectIos = useCallback(() => {
    setDevice("ios");
  }, []);
  const onSelectAndroid = useCallback(() => {
    setDevice("android");
  }, []);

  return (
    <section className={ENAMEL_CARD} data-testid="mobile-fold-preview">
      <FoldDeviceHeader
        device={device}
        onSelectAndroid={onSelectAndroid}
        onSelectIos={onSelectIos}
      />
      <div className="p-4">
        <FoldPhoneScreen
          foldLimit={foldLimit}
          handle={handle}
          isFoldClipped={isFoldClipped}
          length={activeLine1.length}
          line2={line2}
          visible={visible}
        />
        <p
          className={
            isFoldClipped
              ? "mt-2.5 text-[12px] font-semibold text-[#ffc20e]"
              : "mt-2.5 text-[12px] text-[#86efac]"
          }
        >
          {isFoldClipped
            ? `Line 1 clips past ${String(foldLimit)} chars on ${device.toUpperCase()} — tighten above "Show more".`
            : `Line 1 fits cleanly above ${device.toUpperCase()} "Show more" fold.`}
        </p>
      </div>
    </section>
  );
}

function DishwasherBox({ activeLine1 }: { readonly activeLine1: string }) {
  const dishwasher = useMemo(() => checkDishwasherClarity(activeLine1), [activeLine1]);
  const cls = dishwasher.passed
    ? "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[11px] font-bold text-[#125c28]"
    : "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold text-[#92400e]";
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#0f172a]">Dishwasher + Child Clarity</span>
        <span className={cls}>
          {String(dishwasher.score)}/100 · {String(dishwasher.wordCount)} words
        </span>
      </div>
      {dishwasher.issues.length === 0 ? (
        <p className="mt-1 text-[#125c28]">Instant plain-English scan — zero heavy jargon.</p>
      ) : (
        <ul className="mt-1.5 space-y-1 text-[#92400e]">
          {dishwasher.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PayoffBox({
  activeLine1,
  line2,
}: {
  readonly activeLine1: string;
  readonly line2: string;
}) {
  const payoff = useMemo(() => checkHookPayoff(activeLine1, line2), [activeLine1, line2]);
  const cls = payoff.passed
    ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[11px] font-bold text-[#125c28]"
    : payoff.baitAndSwitchRisk
      ? "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2 py-0.5 text-[11px] font-bold text-[#b31623]"
      : "rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#475569]";
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#0f172a]">Line-2 Payoff Integrity</span>
        <span className={cls}>
          {payoff.passed
            ? "Payoff Solid"
            : payoff.baitAndSwitchRisk
              ? "-61.8 Risk"
              : "Needs Line 2"}
        </span>
      </div>
      {payoff.issues.length === 0 ? (
        <p className="mt-1 text-[#125c28]">Line 2 pays directly for Line 1&rsquo;s promise.</p>
      ) : (
        <ul className="mt-1.5 space-y-1 text-[#b31623]">
          {payoff.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MilestoneReframeBox({ text }: { readonly text: string }) {
  const milestone = useMemo(() => detectUnimpressedPersonMilestone(text), [text]);
  if (!milestone.needsUnimpressedPersonReframe) {
    return null;
  }
  return (
    <div
      className="rounded-[6px] border border-[#b45309] bg-[#fffbeb] p-3"
      data-testid="unimpressed-person-prompt"
    >
      <p className="font-bold text-[#92400e]">Unimpressed Person in Your House Reframe (Ch 8)</p>
      <p className="mt-1 text-[#0f172a]">{milestone.reframePrompt}</p>
      <p className="mt-1 text-[11px] text-[#475569]">
        Detected milestone: {milestone.detectedMilestones.join(", ")}
      </p>
    </div>
  );
}

interface FoldAndChecksProps {
  readonly activeLine1: string;
  readonly line2: string;
  readonly fullBody: string;
  readonly handle: string;
}

export function FoldAndChecksColumn({ activeLine1, line2, fullBody, handle }: FoldAndChecksProps) {
  return (
    <div className="space-y-4">
      <MobileFoldPreviewCard activeLine1={activeLine1} handle={handle} line2={line2} />
      <section className={PORCELAIN_CARD} data-testid="hook-quality-checks">
        <div className="border-b border-[#cbd5e1] px-4 py-3">
          <h3 className="text-[14px] font-bold text-[#0f172a]">
            Dishwasher Clarity &amp; Line-2 Payoff Checks
          </h3>
        </div>
        <div className="space-y-3 p-4 text-[12px]">
          <DishwasherBox activeLine1={activeLine1} />
          <PayoffBox activeLine1={activeLine1} line2={line2} />
          <MilestoneReframeBox text={fullBody.trim().length > 0 ? fullBody : activeLine1} />
        </div>
      </section>
    </div>
  );
}
