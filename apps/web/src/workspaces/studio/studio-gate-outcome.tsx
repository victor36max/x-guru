import { Button } from "@ui-sdk/react/button";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CopyIcon,
  ExternalLinkIcon,
} from "../../components/ui";
import type {
  PublishPostLiveResponseDto,
  PublishPostOfflineResponseDto,
  PublishPostResponseDto,
  QueuePostResponseDto,
} from "../../lib";
import { buildIntentTweetUrl } from "./studio-state";

interface OfflineOutcomeProps {
  readonly res: PublishPostOfflineResponseDto;
  readonly copiedLabel: string | null;
  readonly onCopyMain: () => void;
  readonly onCopyReply: () => void;
}

function OfflineOutcomeCard({ res, copiedLabel, onCopyMain, onCopyReply }: OfflineOutcomeProps) {
  const pack = res.fallback.publishPack;
  const mainUrl = pack?.mainIntentUrl ?? res.fallback.intentUrl ?? buildIntentTweetUrl("");
  const hasReplyCopy = pack?.copyReplyText !== null && pack?.copyReplyText !== undefined;
  const replyUrl = pack?.replyIntentUrl;

  return (
    <div
      className="space-y-3 rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-4 text-[13px] text-[#0f172a]"
      data-testid="gate-offline-publish-pack"
    >
      <p className="font-bold text-[#125c28]">
        Ready to Ship in Local Mode (X API OFF) · 2-Hour Audition Timer Started
      </p>
      <p className="text-[12px] text-[#475569]">{res.fallback.instructions}</p>
      <div className="flex flex-wrap gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopyMain}>
          <CopyIcon className="h-3.5 w-3.5" />
          <span>{copiedLabel === "main" ? "Main Post Copied" : "Copy Main Post"}</span>
        </Button>
        <a className={BTN_PRIMARY} href={mainUrl} rel="noopener noreferrer" target="_blank">
          <span>Open x.com/intent</span>
          <ExternalLinkIcon className="h-3.5 w-3.5" />
        </a>
        {hasReplyCopy ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopyReply}>
            <CopyIcon className="h-3.5 w-3.5" />
            <span>{copiedLabel === "reply" ? "Reply #1 Copied" : "Copy Reply #1"}</span>
          </Button>
        ) : null}
        {replyUrl === null || replyUrl === undefined ? null : (
          <a
            className={BTN_PORCELAIN_SECONDARY}
            href={replyUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            <span>Open Reply #1 Intent</span>
            <ExternalLinkIcon className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}

function LiveOutcomeCard({ res }: { readonly res: PublishPostLiveResponseDto }) {
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-4 text-[13px] text-[#0f172a]"
      data-testid="gate-live-publish-result"
    >
      <p className="font-bold text-[#125c28]">
        Published via X API · Post ID: {res.xPostId ?? "recorded"} · 2-Hour Audition Timer Started
      </p>
      {res.replyXPostId === null ? null : (
        <p className="text-[12px] text-[#125c28]">
          Reply #1 published underneath (ID: {res.replyXPostId}).
        </p>
      )}
      {res.replyError === null ? null : (
        <div className="rounded-[4px] border border-[#b45309] bg-[#fffbeb] p-2.5 text-[12px] text-[#92400e]">
          <p className="font-semibold">{res.replyError.instructions}</p>
        </div>
      )}
    </div>
  );
}

export interface GatePreviewPairProps {
  readonly mainBody: string;
  readonly replyText: string;
  readonly isSplitLink: boolean;
}

export function GatePreviewPair({ mainBody, replyText, isSplitLink }: GatePreviewPairProps) {
  return (
    <div className="grid grid-cols-1 gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4 sm:grid-cols-2">
      <div>
        <p className="text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase">
          Confirmed Main Post
        </p>
        <p className="mt-1 whitespace-pre-line text-[13px] text-[#0f172a]">{mainBody}</p>
      </div>
      <div>
        <p className="text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase">
          Confirmed Reply #1 {isSplitLink ? "(Auto-Split Link)" : "(Seeded Comment)"}
        </p>
        <p className="mt-1 whitespace-pre-line text-[13px] text-[#0f172a]">
          {replyText.length > 0 ? replyText : "No Reply #1 attached (optional)."}
        </p>
      </div>
    </div>
  );
}

interface PublishOutcomeBannerProps {
  readonly publishResult: PublishPostResponseDto | null;
  readonly queueResult: QueuePostResponseDto | null;
  readonly onCopyMain: () => void;
  readonly onCopyReply: () => void;
  readonly copiedLabel: string | null;
}

export function PublishOutcomeBanner(p: PublishOutcomeBannerProps) {
  if (p.queueResult !== null) {
    return (
      <div
        className="space-y-2 rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-4 text-[13px] text-[#0f172a]"
        data-testid="gate-queued-confirmation"
      >
        <p className="font-bold text-[#125c28]">
          Added to Self-Competition Spacing Queue ({p.queueResult.post.scheduledFor ?? "scheduled"})
        </p>
        <p className="text-[12px] text-[#475569]">
          Competing posts in 2h window: {String(p.queueResult.spacing.competingPostsCount)}.{" "}
          {p.queueResult.offlinePack.instructions}
        </p>
      </div>
    );
  }
  if (p.publishResult === null) {
    return null;
  }
  return p.publishResult.mode === "offline" ? (
    <OfflineOutcomeCard
      copiedLabel={p.copiedLabel}
      onCopyMain={p.onCopyMain}
      onCopyReply={p.onCopyReply}
      res={p.publishResult}
    />
  ) : (
    <LiveOutcomeCard res={p.publishResult} />
  );
}
