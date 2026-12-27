import { type ScratchpadExpiryResult, evaluateScratchpadExpiry } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ClockIcon,
  ENAMEL_CARD,
  TrashIcon,
} from "../../components/ui";
import type { PostDto } from "../../lib";

interface ScratchItemRowProps {
  readonly post: PostDto;
  readonly isActive: boolean;
  readonly ageLabel: string;
  readonly onLoad: (post: PostDto) => void;
  readonly onTrash: (postId: string) => void;
  readonly trashPending: boolean;
}

interface EvaluatedScratch {
  readonly post: PostDto;
  readonly expiry: ScratchpadExpiryResult;
}

function getPreview(body: string, maxLen: number, fallback: string): string {
  const first = body.trim().split("\n")[0]?.slice(0, maxLen) ?? "";
  return first.length > 0 ? first : fallback;
}

function ExpiredScratchRow(p: ScratchItemRowProps) {
  const handleLoad = useCallback(() => {
    p.onLoad(p.post);
  }, [p]);
  const handleTrash = useCallback(() => {
    p.onTrash(p.post.id);
  }, [p]);
  const preview = getPreview(p.post.body, 72, "(Empty scratchpad)");

  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#e21d2d] bg-white px-4 py-3 text-[#0f172a]"
      data-agent-item={`post:${p.post.id}`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-[#0f172a]">{preview}</p>
        <p className="tnum mt-0.5 text-[12px] font-medium text-[#b31623]">{p.ageLabel}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button className={BTN_PRIMARY} onClick={handleLoad}>
          Load &amp; Ship
        </Button>
        <Button
          aria-label={`Trash scratchpad ${preview}`}
          className={BTN_DANGER_PORCELAIN}
          disabled={p.trashPending}
          onClick={handleTrash}
        >
          <TrashIcon className="h-3.5 w-3.5" />
          <span>Trash</span>
        </Button>
      </div>
    </li>
  );
}

function ActiveScratchChip(p: ScratchItemRowProps) {
  const handleLoad = useCallback(() => {
    p.onLoad(p.post);
  }, [p]);
  const handleTrash = useCallback(() => {
    p.onTrash(p.post.id);
  }, [p]);
  const preview = getPreview(p.post.body, 44, "(Untitled scratchpad)");

  return (
    <div
      className={
        p.isActive
          ? "flex items-center gap-2 rounded-[6px] border border-[#1e5bff] bg-[#eff4ff] px-3 py-1.5 text-[#0f172a]"
          : "flex items-center gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-1.5 text-[#dbe4f5]"
      }
      data-agent-item={`post:${p.post.id}`}
    >
      <Button
        className="max-w-[220px] truncate text-left text-[12px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff]"
        onClick={handleLoad}
      >
        {preview}
      </Button>
      <span
        className={
          p.isActive
            ? "tnum text-[11px] font-semibold text-[#1548cc]"
            : "tnum text-[11px] text-[#94a3b8]"
        }
      >
        {p.ageLabel}
      </span>
      <Button
        aria-label={`Trash active scratchpad ${preview}`}
        className={
          p.isActive
            ? "rounded-[4px] p-1 text-[#b31623] hover:bg-[#fef2f2]"
            : "rounded-[4px] p-1 text-[#94a3b8] hover:text-[#fcc2c7]"
        }
        disabled={p.trashPending}
        onClick={handleTrash}
      >
        <TrashIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function ExpiredScratchBanner({
  items,
  activePostId,
  trashPending,
  onLoadPost,
  onTrashPost,
}: {
  readonly items: readonly EvaluatedScratch[];
  readonly activePostId: string | null;
  readonly trashPending: boolean;
  readonly onLoadPost: (post: PostDto) => void;
  readonly onTrashPost: (postId: string) => void;
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="24-Hour Ship-or-Trash gate"
      className="rounded-[8px] border border-[#e21d2d] bg-[#111b3e] p-4"
      data-testid="ship-or-trash-banner"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#fcc2c7]">
          <ClockIcon className="h-4 w-4 shrink-0 text-[#e21d2d]" />
          <h2 className="text-[14px] font-bold text-white">
            24-Hour Ship-or-Trash ({String(items.length)} expired scratchpad
            {items.length === 1 ? "" : "s"})
          </h2>
        </div>
        <span className="text-[12px] text-[#dbe4f5]">
          Zero passive drafts graveyard — finish and post now, or trash it.
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map(({ post, expiry }) => (
          <ExpiredScratchRow
            key={post.id}
            ageLabel={expiry.message}
            isActive={post.id === activePostId}
            onLoad={onLoadPost}
            onTrash={onTrashPost}
            post={post}
            trashPending={trashPending}
          />
        ))}
      </ul>
    </section>
  );
}

function ActiveScratchBar(p: {
  readonly items: readonly EvaluatedScratch[];
  readonly activePostId: string | null;
  readonly trashPending: boolean;
  readonly onLoadPost: (post: PostDto) => void;
  readonly onTrashPost: (postId: string) => void;
  readonly onStartFresh: () => void;
}) {
  return (
    <div
      className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}
      data-testid="studio-scratchpad-strip"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
          24h Scratchpads ({String(p.items.length)})
        </span>
        {p.items.length === 0 ? (
          <span className="text-[12px] text-[#dbe4f5]">
            Clean desk — unfinished notes expire to Ship-or-Trash at 24h.
          </span>
        ) : (
          p.items
            .slice(0, 4)
            .map(({ post, expiry }) => (
              <ActiveScratchChip
                key={post.id}
                ageLabel={`${String(Math.max(1, Math.ceil(expiry.remainingMs / 3_600_000)))}h left`}
                isActive={post.id === p.activePostId}
                onLoad={p.onLoadPost}
                onTrash={p.onTrashPost}
                post={post}
                trashPending={p.trashPending}
              />
            ))
        )}
      </div>
      {p.activePostId === null ? null : (
        <Button className={BTN_SECONDARY} onClick={p.onStartFresh}>
          New Blank Post
        </Button>
      )}
    </div>
  );
}

export interface StudioShipOrTrashStripProps {
  readonly scratchPosts: readonly PostDto[];
  readonly activePostId: string | null;
  readonly nowMs: number;
  readonly trashPending: boolean;
  readonly onLoadPost: (post: PostDto) => void;
  readonly onTrashPost: (postId: string) => void;
  readonly onStartFresh: () => void;
}

export function StudioShipOrTrashStrip(props: StudioShipOrTrashStripProps) {
  const { expiredItems, activeItems } = useMemo(() => {
    const expired: EvaluatedScratch[] = [];
    const active: EvaluatedScratch[] = [];
    for (const post of props.scratchPosts) {
      const createdMs = Date.parse(post.createdAt);
      const expiry = evaluateScratchpadExpiry(
        Number.isNaN(createdMs) ? props.nowMs : createdMs,
        props.nowMs,
      );
      if (expiry.requiresShipOrTrash) {
        expired.push({ post, expiry });
      } else {
        active.push({ post, expiry });
      }
    }
    return { expiredItems: expired, activeItems: active };
  }, [props.nowMs, props.scratchPosts]);

  return (
    <div className="space-y-3">
      <ExpiredScratchBanner
        activePostId={props.activePostId}
        items={expiredItems}
        onLoadPost={props.onLoadPost}
        onTrashPost={props.onTrashPost}
        trashPending={props.trashPending}
      />
      <ActiveScratchBar
        activePostId={props.activePostId}
        items={activeItems}
        onLoadPost={props.onLoadPost}
        onStartFresh={props.onStartFresh}
        onTrashPost={props.onTrashPost}
        trashPending={props.trashPending}
      />
    </div>
  );
}
