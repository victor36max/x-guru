import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import { BTN_PORCELAIN_SECONDARY } from "../../components/ui";
import { type ReplyLogEntryDto, isSentHumanReply, promoteReplyToStudio } from "../../lib";

function LoggedReplyPromoterRow({ entry }: { readonly entry: ReplyLogEntryDto }) {
  const handlePromote = useCallback(() => {
    promoteReplyToStudio(entry.replyBody, `Reply to @${entry.targetHandle}`);
  }, [entry.replyBody, entry.targetHandle]);
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2">
      <div className="min-w-0 flex-1 space-y-0.5">
        <span className="text-[11px] font-bold text-[#475569]">@{entry.targetHandle}</span>
        <p className="line-clamp-2 text-[12px] text-[#0f172a]">{entry.replyBody}</p>
      </div>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid={`promote-logged-reply-${entry.id}`}
        onClick={handlePromote}
      >
        Turn Into Post
      </Button>
    </li>
  );
}

export function TodayLoggedRepliesPromoter({
  repliesToday,
}: {
  readonly repliesToday: readonly ReplyLogEntryDto[];
}) {
  const sentReplies = useMemo(
    () => repliesToday.filter((entry) => isSentHumanReply(entry)).slice(0, 5),
    [repliesToday],
  );
  if (sentReplies.length === 0) {
    return null;
  }
  return (
    <div className="space-y-2 border-t border-[#cbd5e1] pt-3" data-testid="logged-replies-promoter">
      <p className="text-[12px] font-bold text-[#0f172a]">
        Promote Your Best Logged Reply Into a Standalone Post
      </p>
      <ul className="space-y-1.5">
        {sentReplies.map((entry) => (
          <LoggedReplyPromoterRow key={entry.id} entry={entry} />
        ))}
      </ul>
    </div>
  );
}
