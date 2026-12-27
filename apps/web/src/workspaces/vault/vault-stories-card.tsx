import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import { BTN_DANGER_PORCELAIN, BTN_PORCELAIN_SECONDARY, TrashIcon } from "../../components/ui";
import type { StoryDto } from "../../lib";

function DeleteStoryDialog({
  storyTitle,
  isDeleting,
  onConfirm,
}: {
  readonly storyTitle: string;
  readonly isDeleting: boolean;
  readonly onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        aria-label={`Remove story ${storyTitle}`}
        className={BTN_DANGER_PORCELAIN}
      >
        <TrashIcon className="h-3.5 w-3.5" />
        <span>Remove</span>
      </AlertDialogTrigger>
      <AlertDialogBackdrop />
      <AlertDialogContent className="w-[min(92vw,440px)] rounded-[8px] border border-[#e21d2d] bg-[#080e24] p-5 text-[#f8fafc]">
        <AlertDialogTitle className="text-[16px] font-bold text-white">
          Remove story card?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-[13px] leading-[1.5] text-[#dbe4f5]">
          Permanently deletes &ldquo;{storyTitle}&rdquo; from your Personal Story Bank.
        </AlertDialogDescription>
        <div className="mt-4 flex justify-end gap-2">
          <AlertDialogClose className={BTN_PORCELAIN_SECONDARY}>Cancel</AlertDialogClose>
          <AlertDialogClose
            action={onConfirm}
            className={BTN_DANGER_PORCELAIN}
            data-agent-confirm={`Deletes story "${storyTitle}" from the Personal Story Bank`}
            disabled={isDeleting}
            value="confirm"
          >
            Confirm Delete Story
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function StoryCardBody({
  story,
  pillarLabel,
}: {
  readonly story: StoryDto;
  readonly pillarLabel: string | null;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[14px] font-bold text-[#0f172a]">{story.title}</h4>
        {pillarLabel === null ? null : (
          <span className="rounded-full border border-[#1e5bff] bg-[#eff4ff] px-2 py-0.5 text-[11px] font-semibold text-[#1548cc]">
            {pillarLabel}
          </span>
        )}
        <span className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
          Used {String(story.usedCount)}x
        </span>
      </div>
      <p className="max-w-[70ch] text-[13px] text-[#0f172a]">{story.sharpDetail}</p>
      <p className="max-w-[70ch] text-[12px] text-[#475569]">
        <span className="font-semibold text-[#0f172a]">Only-I-know detail: </span>
        {story.onlyIKnowFact}
      </p>
    </div>
  );
}

export function StoryCardItem({
  story,
  pillarLabel,
  onEdit,
  onDelete,
  isDeleting,
}: {
  readonly story: StoryDto;
  readonly pillarLabel: string | null;
  readonly onEdit: (story: StoryDto) => void;
  readonly onDelete: (id: string) => void;
  readonly isDeleting: boolean;
}) {
  const handleEdit = useCallback(() => {
    onEdit(story);
  }, [onEdit, story]);
  const handleDelete = useCallback(() => {
    onDelete(story.id);
  }, [onDelete, story.id]);
  return (
    <li
      className="flex flex-wrap items-start justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-4"
      data-agent-item={`story:${story.id}`}
    >
      <StoryCardBody pillarLabel={pillarLabel} story={story} />
      <div className="flex shrink-0 items-center gap-2">
        <Button
          aria-label={`Edit story ${story.title}`}
          className={BTN_PORCELAIN_SECONDARY}
          onClick={handleEdit}
        >
          Edit
        </Button>
        <DeleteStoryDialog
          isDeleting={isDeleting}
          onConfirm={handleDelete}
          storyTitle={story.title}
        />
      </div>
    </li>
  );
}
