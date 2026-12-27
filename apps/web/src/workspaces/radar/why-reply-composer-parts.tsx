import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";

export interface WhyComposerFieldsProps {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyIsMutual: boolean;
  readonly replyBody: string;
  readonly onReplyHandleChange: (v: string) => void;
  readonly onMutualChange: (c: boolean | "indeterminate") => void;
  readonly onReplyBodyChange: (v: string) => void;
}

function WhyComposerHeader({
  replyHandle,
  replyParentText,
  replyIsMutual,
}: {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyIsMutual: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          Human Reply Composer (Receptionist-Reply Linter Active)
        </h3>
        {replyIsMutual ? (
          <span className="rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-bold text-[#1548cc]">
            4x Mutual (20 vs 5)
          </span>
        ) : null}
      </div>
      {replyParentText.length > 0 ? (
        <p className="rounded-[4px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#475569]">
          Replying to <span className="font-bold text-[#0f172a]">@{replyHandle}</span>: &ldquo;
          {replyParentText}&rdquo;
        </p>
      ) : null}
    </>
  );
}

export function WhyComposerFields(p: WhyComposerFieldsProps) {
  return (
    <>
      <WhyComposerHeader
        replyHandle={p.replyHandle}
        replyIsMutual={p.replyIsMutual}
        replyParentText={p.replyParentText}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Target @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onReplyHandleChange}
            placeholder="@reader_name"
            value={p.replyHandle}
          />
        </Field>
        <div className="flex items-end">
          <CheckboxField
            checked={p.replyIsMutual}
            className="flex w-full items-center gap-2 rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5"
            label="Mutual follower (4x weight)"
            onCheckedChange={p.onMutualChange}
          />
        </div>
      </div>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Your Reply (Ask &ldquo;Why?&rdquo;, Never Just &ldquo;Thanks!&rdquo;)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={p.onReplyBodyChange}
          placeholder='Turn "nice chart" into a person: "Why?" / "What happened then?" / "Which one would you pick?"'
          rows={3}
          value={p.replyBody}
        />
      </Field>
    </>
  );
}

export function WhyComposerActions(p: {
  readonly isPending: boolean;
  readonly canPromote: boolean;
  readonly replyIntentUrl: string;
  readonly onCopy: () => void;
  readonly onPromote: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={p.isPending} type="submit">
        {p.isPending ? "Logging…" : "Log Human Reply"}
      </Button>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid="why-composer-turn-into-post-btn"
        disabled={!p.canPromote}
        onClick={p.onPromote}
      >
        Turn Into Post
      </Button>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopy}>
        Copy Reply
      </Button>
      <a
        className={BTN_PORCELAIN_SECONDARY}
        href={p.replyIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open Reply in X
      </a>
    </div>
  );
}
