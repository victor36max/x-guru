import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  SKELETON_ENAMEL,
  TrashIcon,
} from "../../components/ui";
import { type ImportedPostDto, copyToClipboard } from "../../lib";

function SelfQuoteItemRow({ post }: { readonly post: ImportedPostDto }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const onCopy = useCallback(() => {
    setCopyError(null);
    void copyToClipboard(post.body).then((ok) => {
      if (ok) {
        setCopied(true);
        setCopyError(null);
      } else {
        setCopied(false);
        setCopyError("Clipboard unavailable. Select and copy the text manually.");
      }
      return ok;
    });
  }, [post.body]);

  const snippet = post.body.length > 100 ? `${post.body.slice(0, 100)}…` : post.body;

  return (
    <li className="space-y-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[13px] leading-[1.45] text-[#dbe4f5]">&ldquo;{snippet}&rdquo;</p>
      {copyError === null ? null : (
        <p className="text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {copyError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="tnum text-[11px] text-[#94a3b8]">
          {String(post.views)} views · {String(post.bookmarks)} bookmarks
        </span>
        <div className="flex items-center gap-1.5">
          <Button className={BTN_SECONDARY} onClick={onCopy}>
            {copied ? "Copied" : "Copy Text"}
          </Button>
          <Link className={BTN_PRIMARY} to="/studio">
            Draft Self-Quote
          </Link>
        </div>
      </div>
    </li>
  );
}

function ExpiredScratchItemRow({
  post,
  isPending,
  onDeletePost,
}: {
  readonly post: ImportedPostDto;
  readonly isPending: boolean;
  readonly onDeletePost: (postId: string) => void;
}) {
  const onTrash = useCallback(() => {
    onDeletePost(post.id);
  }, [onDeletePost, post.id]);

  const snippet = post.body.length > 84 ? `${post.body.slice(0, 84)}…` : post.body;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#ffc20e]/40 bg-[#080e24] px-3 py-2.5">
      <p className="min-w-0 flex-1 text-[12px] text-[#dbe4f5]">{snippet}</p>
      <div className="flex items-center gap-1.5">
        <Link className={BTN_SECONDARY} to="/studio">
          Ship
        </Link>
        <Button
          aria-label="Trash expired scratchpad"
          className={BTN_SECONDARY}
          disabled={isPending}
          focusableWhenDisabled
          onClick={onTrash}
        >
          <TrashIcon className="h-3.5 w-3.5" />
          <span>Trash</span>
        </Button>
      </div>
    </li>
  );
}

function ExpiredScratchSection({
  expiredScratch,
  isDeletingPost,
  deleteError,
  onDeletePost,
}: {
  readonly expiredScratch: readonly ImportedPostDto[];
  readonly isDeletingPost: boolean;
  readonly deleteError: string | null;
  readonly onDeletePost: (postId: string) => void;
}) {
  if (expiredScratch.length === 0) {
    return null;
  }
  return (
    <div
      className="mt-4 space-y-2 border-t border-[#24345e] pt-3"
      data-testid="expired-scratch-list"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="tnum text-[13px] font-bold text-[#fde07a]">
          24h Scratchpad Ship-or-Trash ({String(expiredScratch.length)})
        </h3>
        <span className="text-[11px] text-[#94a3b8]">No drafts graveyard</span>
      </div>
      {deleteError === null ? null : (
        <p className="text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {deleteError}
        </p>
      )}
      <ul className="space-y-2">
        {expiredScratch.map((post) => (
          <ExpiredScratchItemRow
            key={post.id}
            isPending={isDeletingPost}
            onDeletePost={onDeletePost}
            post={post}
          />
        ))}
      </ul>
    </div>
  );
}

function SelfQuoteListBody({
  selfQuoteDue,
  isLoading,
}: {
  readonly selfQuoteDue: readonly ImportedPostDto[];
  readonly isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <div className="mt-3 space-y-2">
        <div className={`h-16 w-full ${SKELETON_ENAMEL}`} />
      </div>
    );
  }
  if (selfQuoteDue.length === 0) {
    return (
      <p className="mt-2.5 text-[13px] leading-[1.5] text-[#94a3b8]">
        No posts past their 48h TTL in the Day +4–7 window yet. Strong posts reappear here so you
        can self-quote with a sharper angle or missing detail.
      </p>
    );
  }
  return (
    <ul className="mt-3 space-y-2.5">
      {selfQuoteDue.map((post) => (
        <SelfQuoteItemRow key={post.id} post={post} />
      ))}
    </ul>
  );
}

export function SelfQuoteAndScratchCard({
  selfQuoteDue,
  expiredScratch,
  isLoading,
  isDeletingPost,
  deleteError,
  onDeletePost,
}: {
  readonly selfQuoteDue: readonly ImportedPostDto[];
  readonly expiredScratch: readonly ImportedPostDto[];
  readonly isLoading: boolean;
  readonly isDeletingPost: boolean;
  readonly deleteError: string | null;
  readonly onDeletePost: (postId: string) => void;
}) {
  return (
    <section
      aria-label="Day +4 to +7 Self-Quote Nudges"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="self-quote-nudges-card"
      id="self-quote-nudges"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Day +4–7 Self-Quote Nudges</h2>
        <span className="tnum rounded-full border border-[#24345e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#dbe4f5]">
          {String(selfQuoteDue.length)} due
        </span>
      </div>
      <SelfQuoteListBody isLoading={isLoading} selfQuoteDue={selfQuoteDue} />
      <ExpiredScratchSection
        deleteError={deleteError}
        expiredScratch={expiredScratch}
        isDeletingPost={isDeletingPost}
        onDeletePost={onDeletePost}
      />
    </section>
  );
}
