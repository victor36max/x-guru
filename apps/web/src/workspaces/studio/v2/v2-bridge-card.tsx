import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../../components/ui";
import type { V2CommentClusterDto } from "../../../lib";
import {
  type BreakoutCandidate,
  DEFAULT_V2_OPENERS,
  buildV1ToV2BridgeIntentUrl,
} from "./v2-helpers";

export { V2_EXECUTION_STEPS } from "@x-guru/core";
export { V2HeaderStrip } from "./v2-header-strip";
export { DEFAULT_V2_OPENERS };

export function StudioBreakoutBanner({
  breakouts,
  onOpenV2,
}: {
  readonly breakouts: readonly BreakoutCandidate[];
  readonly onOpenV2: () => void;
}) {
  const top = breakouts.find(
    (b) =>
      b.evaluation.urgency === "immediate_same_day" || b.evaluation.urgency === "warm_within_48h",
  );
  if (top === undefined) {
    return null;
  }
  return (
    <output
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#ffc20e] bg-[#111b3e] px-4 py-3"
      data-testid="v2-breakout-banner"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="tnum text-[13px] font-bold text-[#fde047]">
          V2 Breakout Alert ({top.evaluation.multiplier.toFixed(1)}x median ·{" "}
          {String(top.post.views)} views)
        </p>
        <p className="truncate text-[12px] text-[#dbe4f5]">
          Ch 11 Same-Day Rule: drop the daily plan, mine comments, and ship V2 within 24 hours.
        </p>
      </div>
      <Button className={BTN_PRIMARY} onClick={onOpenV2}>
        Open V2 Same-Day Studio
      </Button>
    </output>
  );
}

export function V2OpenerButton({
  opener,
  onUseOpener,
}: {
  readonly opener: string;
  readonly onUseOpener: (opener: string) => void;
}) {
  const handleClick = useCallback(() => {
    onUseOpener(opener);
  }, [onUseOpener, opener]);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2">
      <p className="text-[13px] font-medium text-[#0f172a]">&ldquo;{opener}&rdquo;</p>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleClick}>
        Draft V2 in Composer
      </Button>
    </div>
  );
}

export function V2ClustersGrid({
  clusters,
}: {
  readonly clusters: readonly V2CommentClusterDto[];
}) {
  return (
    <div className="grid gap-3 pt-1 md:grid-cols-2" data-testid="v2-mined-clusters">
      {clusters.map((cluster) => (
        <div
          key={cluster.clusterType}
          className="space-y-1.5 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[#0f172a]">{cluster.clusterLabel}</span>
            <span className="tnum rounded-full border border-[#1e5bff] bg-[#eff4ff] px-2 py-0.5 text-[11px] font-bold text-[#1548cc]">
              {String(cluster.commentCount)}
            </span>
          </div>
          <ul className="space-y-1 text-[12px] text-[#334155]">
            {cluster.sampleComments.map((sample) => (
              <li key={sample}>• {sample}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function resolveBridgeReplyText(bridgeReply: string, v2Url: string): string {
  const cleanUrl = v2Url.trim();
  if (cleanUrl.length === 0) {
    return bridgeReply;
  }
  return bridgeReply.includes("[link V2 post]")
    ? bridgeReply.replace("[link V2 post]", cleanUrl)
    : `${bridgeReply.trim()} ${cleanUrl}`;
}

interface V2BridgeCardProps {
  readonly v1XPostId: string | null;
  readonly v2Url: string;
  readonly bridgeReply: string;
  readonly onChangeV2Url: (v: string) => void;
  readonly onChangeBridge: (v: string) => void;
  readonly onCopyBridge: () => void;
  readonly copiedLabel: string | null;
}

function V2BridgeInputs({
  v2Url,
  bridgeReply,
  onChangeV2Url,
  onChangeBridge,
}: {
  readonly v2Url: string;
  readonly bridgeReply: string;
  readonly onChangeV2Url: (v: string) => void;
  readonly onChangeBridge: (v: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>V2 Post URL (once shipped)</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onChangeV2Url}
          placeholder="https://x.com/yourhandle/status/..."
          value={v2Url}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Bridge Reply Draft under V1</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={onChangeBridge} value={bridgeReply} />
      </Field>
    </div>
  );
}

export function V2BridgeCard(props: V2BridgeCardProps) {
  const intentUrl = useMemo(() => {
    const text = resolveBridgeReplyText(props.bridgeReply, props.v2Url);
    return buildV1ToV2BridgeIntentUrl(props.v1XPostId, text);
  }, [props.bridgeReply, props.v1XPostId, props.v2Url]);
  return (
    <section
      aria-label="V1 to V2 Traffic Bridge"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="v2-traffic-bridge-card"
    >
      <h3 className="text-[15px] font-bold text-[#0f172a]">
        1-Click V1 -&gt; V2 Traffic Bridge Reply (Step 5)
      </h3>
      <V2BridgeInputs
        bridgeReply={props.bridgeReply}
        onChangeBridge={props.onChangeBridge}
        onChangeV2Url={props.onChangeV2Url}
        v2Url={props.v2Url}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PRIMARY} onClick={props.onCopyBridge}>
          Copy V1-&gt;V2 Bridge Reply
        </Button>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={intentUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open x.com/intent Reply under V1
        </a>
        {props.copiedLabel === null ? null : (
          <output className="text-[12px] font-semibold text-[#125c28]">{props.copiedLabel}</output>
        )}
      </div>
    </section>
  );
}
