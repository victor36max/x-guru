import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ENAMEL_CARD,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import type { PostDto } from "../../../lib";
import type { StudioDraftState } from "../studio-state";
import {
  DEFAULT_V2_OPENERS,
  StudioBreakoutBanner,
  V2BridgeCard,
  V2ClustersGrid,
  V2OpenerButton,
  V2_EXECUTION_STEPS,
} from "./v2-bridge-card";
import { useV2StudioController } from "./v2-hooks";

export { StudioBreakoutBanner };

type V2Ctrl = ReturnType<typeof useV2StudioController>;

function V2HeaderStrip({ ctrl }: { readonly ctrl: V2Ctrl }) {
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

function V2SelectedPostSnapshot({ ctrl }: { readonly ctrl: V2Ctrl }) {
  if (ctrl.selectedPost === null) {
    return (
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Hours Elapsed Since V1 (Manual Timer)
        </FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={ctrl.setManualHoursAgo}
          type="number"
          value={ctrl.manualHoursAgo}
        />
      </Field>
    );
  }
  return (
    <div
      className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px]"
      data-agent-item={`post:${ctrl.selectedPost.id}`}
    >
      <p className="font-bold text-[#0f172a]">Selected V1 Snapshot</p>
      <p className="mt-1 line-clamp-2 text-[#475569]">{ctrl.selectedPost.body}</p>
      <p className="tnum mt-1.5 font-semibold text-[#1548cc]">
        {String(ctrl.selectedPost.views)} views · {String(ctrl.selectedPost.replies)} replies ·{" "}
        {String(ctrl.selectedPost.bookmarks)} bookmarks
      </p>
    </div>
  );
}

function V2SourceSelector({ ctrl }: { readonly ctrl: V2Ctrl }) {
  const postOptions: SelectOption[] = useMemo(
    () => [
      { value: "__manual__", label: "Manual Breakout Trigger (Offline / Custom V1)" },
      ...ctrl.publishedPosts.map((p) => {
        const mult = ctrl.rollingMedian > 0 ? p.views / ctrl.rollingMedian : 0;
        const badge = mult >= 5 ? `[${mult.toFixed(1)}x BREAKOUT] ` : "";
        return {
          value: p.id,
          label: `${badge}${p.body.split("\n")[0]?.slice(0, 56) ?? "Published Post"} (${String(p.views)} views)`,
        };
      }),
    ],
    [ctrl.publishedPosts, ctrl.rollingMedian],
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          description="Auto-highlights >=5x median breakouts, or select Manual Breakout when X API is OFF."
          items={postOptions}
          label="V1 Breakout Source Post"
          onValueChange={ctrl.handleSelectPost}
          value={ctrl.selectedPostId}
        />
        <V2SelectedPostSnapshot ctrl={ctrl} />
      </div>
      {ctrl.selectedPost === null ? (
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>V1 Original Post Text</FieldLabel>
          <Textarea
            className={`${PORCELAIN_TEXTAREA} min-h-[72px]`}
            onValueChange={ctrl.setManualV1Body}
            value={ctrl.manualV1Body}
          />
        </Field>
      ) : null}
    </>
  );
}

function V2MinerHeader({
  ctrl,
  xApiEnabled,
}: {
  readonly ctrl: V2Ctrl;
  readonly xApiEnabled: boolean;
}) {
  const canSyncLive =
    xApiEnabled && ctrl.selectedPost?.xPostId !== null && ctrl.selectedPost?.xPostId !== undefined;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          AI Comment Gap &amp; Objection Miner
        </h3>
        <p className="text-[12px] text-[#475569]">
          Extracts every &ldquo;you forgot&rdquo; gap and &ldquo;this is wrong because&rdquo;
          objection.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canSyncLive ? (
          <Button
            className={BTN_PRIMARY}
            disabled={ctrl.syncPending}
            onClick={ctrl.handleSyncReplies}
          >
            {ctrl.syncPending ? "Syncing Replies…" : "Sync Live Replies from X (1 Call)"}
          </Button>
        ) : (
          <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569]">
            {xApiEnabled
              ? "Link an X Post ID to sync live replies, or paste below"
              : "Local Mode (X API OFF) — Paste replies below"}
          </span>
        )}
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={ctrl.handleLoadSamples}>
          Load Sample Replies
        </Button>
      </div>
    </div>
  );
}

function V2MinerStatus({ ctrl }: { readonly ctrl: V2Ctrl }) {
  return (
    <>
      {ctrl.statusMessage === null ? null : (
        <output
          className="block rounded-[6px] border border-[#22b14c] bg-[#f0fdf4] px-3 py-2 text-[12px] font-semibold text-[#125c28]"
          data-testid="v2-mine-status"
        >
          {ctrl.statusMessage}
        </output>
      )}
      {ctrl.errorMessage === null ? null : (
        <output
          className="block rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[12px] font-semibold text-[#b31623]"
          role="alert"
        >
          {ctrl.errorMessage}
        </output>
      )}
      {ctrl.mined === null ? null : <V2ClustersGrid clusters={ctrl.mined.clusters} />}
    </>
  );
}

function V2MinerPanel({
  ctrl,
  xApiEnabled,
}: {
  readonly ctrl: V2Ctrl;
  readonly xApiEnabled: boolean;
}) {
  return (
    <div className="space-y-2 border-t border-[#cbd5e1] pt-3">
      <V2MinerHeader ctrl={ctrl} xApiEnabled={xApiEnabled} />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          V1 Replies to Mine (one per line, optional @handle: prefix)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[112px]`}
          onValueChange={ctrl.setCommentsRaw}
          placeholder="@reader: You forgot to include..."
          value={ctrl.commentsRaw}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Human-in-the-loop rule: mines gaps and objections only — never writes final posts.
        </FieldDescription>
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PRIMARY} disabled={ctrl.minePending} onClick={ctrl.handleRunMine}>
          {ctrl.minePending ? "Mining Comments…" : "Mine Gaps & Objections"}
        </Button>
        {ctrl.mined === null ? null : (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={ctrl.handleCopyPrompt}>
            Copy Miner Prompt
          </Button>
        )}
      </div>
      <V2MinerStatus ctrl={ctrl} />
    </div>
  );
}

export function StudioV2Section({
  allPosts,
  nowMs,
  xApiEnabled,
  onCreateV2Draft,
}: {
  readonly allPosts: readonly PostDto[];
  readonly nowMs: number;
  readonly xApiEnabled: boolean;
  readonly onCreateV2Draft: (patch: Partial<StudioDraftState>, message: string) => void;
}) {
  const ctrl = useV2StudioController(allPosts, nowMs, onCreateV2Draft);
  const openers = ctrl.mined?.suggestedV2Openers ?? DEFAULT_V2_OPENERS;
  return (
    <div className="space-y-4" data-testid="v2-studio-section">
      <V2HeaderStrip ctrl={ctrl} />
      <section className={`${PORCELAIN_CARD} space-y-4 p-4`}>
        <V2SourceSelector ctrl={ctrl} />
        <V2MinerPanel ctrl={ctrl} xApiEnabled={xApiEnabled} />
        <div className="space-y-2 border-t border-[#cbd5e1] pt-3">
          <h3 className="text-[15px] font-bold text-[#0f172a]">V2 Announcement Openers (Step 4)</h3>
          <div className="space-y-2">
            {openers.map((opener) => (
              <V2OpenerButton key={opener} onUseOpener={ctrl.handleUseOpener} opener={opener} />
            ))}
          </div>
        </div>
      </section>
      <V2BridgeCard
        bridgeReply={ctrl.bridgeReply}
        copiedLabel={ctrl.bridgeCopied}
        onChangeBridge={ctrl.setBridgeReply}
        onChangeV2Url={ctrl.setV2Url}
        onCopyBridge={ctrl.handleCopyBridge}
        v1XPostId={ctrl.selectedPost?.xPostId ?? null}
        v2Url={ctrl.v2Url}
      />
    </div>
  );
}
