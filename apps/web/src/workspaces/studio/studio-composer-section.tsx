import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  ArrowRightIcon,
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
  TrashIcon,
} from "../../components/ui";
import type { TopicPillarDto } from "../../lib";
import { ComposerMetaRow } from "./studio-composer-meta";
import { StudioLintersPanel } from "./studio-linters-panel";
import { type StudioDraftState, extractFirstTwoLines, replaceFirstLine } from "./studio-state";

export interface StudioComposerSectionProps {
  readonly draft: StudioDraftState;
  readonly topics: readonly TopicPillarDto[];
  readonly followerCount: number;
  readonly savePending: boolean;
  readonly trashPending: boolean;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly showHookLab: boolean;
  readonly onPatchDraft: (patch: Partial<StudioDraftState>) => void;
  readonly onSaveScratch: () => void;
  readonly onOpenHookLab: () => void;
  readonly onOpenPublishGate: () => void;
  readonly onTrashCurrent: () => void;
}

interface ComposerHeaderProps {
  readonly charCount: number;
  readonly wordCount: number;
  readonly line1Length: number;
}

function ComposerHeader(p: ComposerHeaderProps) {
  const l1Cls =
    p.line1Length > 125
      ? "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-bold text-[#92400e]"
      : "tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">Porcelain Writing Desk</h2>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          Write in plain, blunt human English. Zero AI auto-posts; unfinished notes expire at 24h.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
          {String(p.charCount)} chars · {String(p.wordCount)} words
        </span>
        <span className={l1Cls}>L1: {String(p.line1Length)}/125</span>
      </div>
    </div>
  );
}

interface ComposerBodyFieldsProps {
  readonly draft: StudioDraftState;
  readonly draftedHooksCount: number;
  readonly showHookLab: boolean;
  readonly onBodyChange: (v: string) => void;
  readonly onReplyChange: (v: string) => void;
}

function ComposerBodyFields(p: ComposerBodyFieldsProps) {
  return (
    <>
      <Field className="space-y-1.5" name="studioPostBody">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Main Post Copy</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={p.onBodyChange}
          placeholder="Line 1 is the whole post on mobile.&#10;&#10;Line 2 pays off Line 1 immediately with a concrete fact, price, or action."
          rows={9}
          value={p.draft.body}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          {p.showHookLab
            ? `5-Hook Lab status: ${String(p.draftedHooksCount)}/5 candidate first lines drafted.`
            : "Line 1 decides if a cold reader stops. Keep it concrete and under 125 characters."}
          {p.draft.starterId === null ? "" : ` Linked starter: ${p.draft.starterId}.`}
        </FieldDescription>
      </Field>
      <Field className="space-y-1.5" name="studioReplyOne">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Reply #1 Slot — Split Link or Seeded First Comment (Ch 10 &amp; Ch 24)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={p.onReplyChange}
          placeholder='Optional: paste your link here or seed your playful first comment (e.g. "US is ok )"). Human-confirmed with main post at the gate.'
          rows={3}
          value={p.draft.replyText}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          External links belong in Reply #1 so main-post reach stays unpenalized. Confirmed
          alongside the main post inside the 5-Check Publish Gate.
        </FieldDescription>
      </Field>
    </>
  );
}

interface ComposerFooterProps {
  readonly hasPostId: boolean;
  readonly bodyEmpty: boolean;
  readonly draftedHooksCount: number;
  readonly showHookLab: boolean;
  readonly savePending: boolean;
  readonly trashPending: boolean;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly onTrashCurrent: () => void;
  readonly onOpenHookLab: () => void;
  readonly onSaveScratch: () => void;
  readonly onOpenPublishGate: () => void;
}

function ComposerFooter(p: ComposerFooterProps) {
  const idleMsg = p.hasPostId
    ? "Active 24h scratchpad synced locally"
    : "Unsaved scratchpad — save or go straight to the 5-Check Gate";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage={idleMsg}
        savedMessage={p.savedMessage}
      />
      <div className="flex flex-wrap items-center gap-2">
        {p.hasPostId ? (
          <Button
            className={BTN_DANGER_PORCELAIN}
            disabled={p.trashPending}
            onClick={p.onTrashCurrent}
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>Trash</span>
          </Button>
        ) : null}
        {p.showHookLab ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onOpenHookLab}>
            5-Hook Lab ({String(p.draftedHooksCount)}/5)
          </Button>
        ) : null}
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={p.savePending || p.bodyEmpty}
          onClick={p.onSaveScratch}
        >
          {p.savePending ? "Saving…" : "Save 24h Scratchpad"}
        </Button>
        <Button className={BTN_PRIMARY} disabled={p.bodyEmpty} onClick={p.onOpenPublishGate}>
          <span>Open 5-Check Publish Gate</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function useComposerHandlers(
  draft: StudioDraftState,
  onPatchDraft: (p: Partial<StudioDraftState>) => void,
) {
  const onBodyChange = useCallback(
    (body: string) => {
      onPatchDraft({ body });
    },
    [onPatchDraft],
  );
  const onReplyChange = useCallback(
    (replyText: string) => {
      onPatchDraft({ replyText });
    },
    [onPatchDraft],
  );
  const onSplitLinks = useCallback(
    (mainPost: string, splitReply: string) => {
      const merged =
        draft.replyText.trim().length > 0 && !draft.replyText.includes(splitReply)
          ? `${draft.replyText.trim()}\n${splitReply}`
          : splitReply;
      onPatchDraft({ body: mainPost, replyText: merged, replyIsSplitLink: true });
    },
    [draft.replyText, onPatchDraft],
  );
  const onApplyChairMirror = useCallback(
    (exampleAboutYou: string) => {
      onPatchDraft({ body: replaceFirstLine(draft.body, exampleAboutYou) });
    },
    [draft.body, onPatchDraft],
  );
  return { onBodyChange, onReplyChange, onSplitLinks, onApplyChairMirror };
}

function getComposerMetrics(draft: StudioDraftState) {
  const trimmed = draft.body.trim();
  return {
    line1Length: extractFirstTwoLines(draft.body).line1.length,
    wordCount: trimmed.length === 0 ? 0 : trimmed.split(/\s+/u).length,
    hooksCount: draft.hooks.filter((h) => h.text.trim().length > 0).length,
    bodyEmpty: trimmed.length === 0,
  };
}

export function StudioComposerSection(props: StudioComposerSectionProps) {
  const { draft, onPatchDraft } = props;
  const m = getComposerMetrics(draft);
  const h = useComposerHandlers(draft, onPatchDraft);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <section className={PORCELAIN_CARD}>
        <ComposerHeader
          charCount={draft.body.length}
          line1Length={m.line1Length}
          wordCount={m.wordCount}
        />
        <div className="space-y-4 p-5">
          <ComposerMetaRow draft={draft} onPatchDraft={onPatchDraft} topics={props.topics} />
          <ComposerBodyFields
            draft={draft}
            draftedHooksCount={m.hooksCount}
            onBodyChange={h.onBodyChange}
            onReplyChange={h.onReplyChange}
            showHookLab={props.showHookLab}
          />
        </div>
        <ComposerFooter
          bodyEmpty={m.bodyEmpty}
          draftedHooksCount={m.hooksCount}
          errorMessage={props.errorMessage}
          hasPostId={draft.postId !== null}
          onOpenHookLab={props.onOpenHookLab}
          onOpenPublishGate={props.onOpenPublishGate}
          onSaveScratch={props.onSaveScratch}
          onTrashCurrent={props.onTrashCurrent}
          savePending={props.savePending}
          savedMessage={props.savedMessage}
          showHookLab={props.showHookLab}
          trashPending={props.trashPending}
        />
      </section>
      <StudioLintersPanel
        body={draft.body}
        followerCount={props.followerCount}
        isBookmarkableList={draft.shape === "list"}
        onApplyChairMirror={h.onApplyChairMirror}
        onSplitLinksToReply={h.onSplitLinks}
        postKind={draft.kind}
        topics={props.topics}
      />
    </div>
  );
}
