import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import type { SyntheticEvent } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import type { RadarPostDto, ReplyLogEntryDto } from "../../lib";
import { useCriticTriage } from "./critic-triage-hook";
import { CriticVerdictBox, TriageLogSection } from "./critic-triage-log";

export interface CriticTriageCardProps {
  readonly triageItems: readonly ReplyLogEntryDto[];
  readonly publishedPosts: readonly RadarPostDto[];
}

interface CriticInputFormProps {
  readonly criticHandle: string;
  readonly commentText: string;
  readonly isAbusiveOverride: boolean;
  readonly classifyPending: boolean;
  readonly onHandleChange: (v: string) => void;
  readonly onCommentChange: (v: string) => void;
  readonly onAbusiveChange: (c: boolean | "indeterminate") => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

function CriticInputForm(p: CriticInputFormProps) {
  return (
    <form className="space-y-3" onSubmit={p.onSubmit}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Critic @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onHandleChange}
            placeholder="@skeptic"
            value={p.criticHandle}
          />
        </Field>
        <Field className="space-y-1 sm:col-span-2">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Critical / Negative Comment</FieldLabel>
          <Textarea
            className={PORCELAIN_TEXTAREA}
            onValueChange={p.onCommentChange}
            placeholder='Paste the comment (e.g. "You forgot Germany..." or "bro really called me out 😂")'
            rows={2}
            value={p.commentText}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CheckboxField
          checked={p.isAbusiveOverride}
          className="flex items-center gap-2"
          label="Mark abusive / hostile (force Mute)"
          onCheckedChange={p.onAbusiveChange}
        />
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.classifyPending} type="submit">
          {p.classifyPending ? "Classifying…" : "Classify Critic"}
        </Button>
      </div>
    </form>
  );
}

export function CriticTriageCard({ triageItems, publishedPosts }: CriticTriageCardProps) {
  const s = useCriticTriage(publishedPosts);

  return (
    <section
      aria-label="3-bucket critic triage"
      className={`${PORCELAIN_CARD} space-y-4 p-5`}
      data-testid="critic-triage-card"
    >
      <div className="border-b border-[#cbd5e1] pb-3">
        <h2 className="text-[15px] font-bold text-[#0f172a]">3-Bucket Critic Triage (Ch 24)</h2>
        <p className="text-[12px] text-[#475569]">
          Answer the funny ones, learn from the precise ones (send to V2 backlog), mute the rest.
        </p>
      </div>
      <CriticInputForm
        classifyPending={s.classifyPending}
        commentText={s.commentText}
        criticHandle={s.criticHandle}
        isAbusiveOverride={s.isAbusiveOverride}
        onAbusiveChange={s.onAbusiveChange}
        onCommentChange={s.onCommentChange}
        onHandleChange={s.setCriticHandle}
        onSubmit={s.onClassify}
      />
      {s.verdict === null ? null : (
        <CriticVerdictBox
          funnyReplyDraft={s.funnyReplyDraft}
          isPending={s.actionPending}
          onApplyFunny={s.onApplyFunny}
          onApplyMute={s.onApplyMute}
          onApplyPrecise={s.onApplyPrecise}
          onCopyFunny={s.onCopyFunny}
          onFunnyReplyChange={s.setFunnyReplyDraft}
          verdict={s.verdict}
        />
      )}
      <FormStatusLine
        errorMessage={s.errorMessage}
        idleMessage="Mutes never spend your 80/day reply cap. Precise critiques feed Studio's V2 backlog."
        savedMessage={s.savedMessage}
      />
      <TriageLogSection triageItems={triageItems} />
    </section>
  );
}
