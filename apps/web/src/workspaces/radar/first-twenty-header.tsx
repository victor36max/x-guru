import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";

export function FirstTwentyHeader({ replyCount }: { readonly replyCount: number }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">First-20-Replies Live Tracker</h3>
          <p className="text-[12px] text-[#94a3b8]">
            Stay for the argument — the first 20 responders under your quote are why you did it.
          </p>
        </div>
        <span
          className="tnum shrink-0 whitespace-nowrap text-[20px] font-bold text-[#f8fafc]"
          data-testid="first-20-count"
        >
          {String(replyCount)} / 20
        </span>
      </div>
      <Progress
        aria-label="First 20 replies progress"
        className="w-full"
        max={20}
        value={Math.min(20, replyCount)}
      >
        <ProgressTrack className="h-2.5 w-full overflow-hidden rounded-full border border-[#24345e] bg-[#080e24]">
          <ProgressIndicator className="h-full rounded-full bg-[#22b14c] transition-[width] duration-150" />
        </ProgressTrack>
      </Progress>
    </>
  );
}

export function FirstTwentyInputs(p: {
  readonly targetHandle: string;
  readonly replyBody: string;
  readonly isMutual: boolean;
  readonly onTargetHandleChange: (v: string) => void;
  readonly onReplyBodyChange: (v: string) => void;
  readonly onMutualChange: (c: boolean | "indeterminate") => void;
}) {
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Responder @Handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onTargetHandleChange}
          placeholder="@builder"
          value={p.targetHandle}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Your Human Reply</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={p.onReplyBodyChange}
          placeholder='Answer with a short follow-up question ("Why?", "What happened then?")...'
          rows={2}
          value={p.replyBody}
        />
      </Field>
      <CheckboxField
        checked={p.isMutual}
        description="Mutual replies weigh 4x (20 vs 5 in X's published score)."
        label="Mutual follower (4x priority)"
        onCheckedChange={p.onMutualChange}
      />
    </>
  );
}
