import { STRANGER_ROOM_STEPS } from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  BTN_PORCELAIN_SECONDARY,
  CheckIcon,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";

export { StrangerStepFourSection, type StrangerStepFourProps } from "./stranger-step-four";

export function StrangerStepProgressBar(p: {
  readonly hasThreadUrl: boolean;
  readonly didReadFullPost: boolean;
  readonly didFollowFirst: boolean;
  readonly hasReplyReady: boolean;
}) {
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {STRANGER_ROOM_STEPS.map((step) => {
        const done =
          (step.step === 1 && p.hasThreadUrl) ||
          (step.step === 2 && p.didReadFullPost) ||
          (step.step === 3 && p.didFollowFirst) ||
          (step.step === 4 && p.hasReplyReady);
        return (
          <li
            key={step.step}
            className={`rounded-[6px] border px-2.5 py-2 text-[11px] ${
              done
                ? "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]"
                : "border-[#cbd5e1] bg-white text-[#475569]"
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {done ? <CheckIcon className="h-3 w-3 text-[#22b14c]" /> : null}
              <span>
                {String(step.step)}. {step.title}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface StepOneTwoProps {
  readonly searchIntroUrl: string;
  readonly targetHandle: string;
  readonly threadUrl: string;
  readonly readSummary: string;
  readonly didReadFullPost: boolean;
  readonly onTargetHandleChange: (v: string) => void;
  readonly onThreadUrlChange: (v: string) => void;
  readonly onReadSummaryChange: (v: string) => void;
  readonly onDidReadChange: (c: CheckedState) => void;
}

function StepOneTwoInputs(p: {
  readonly targetHandle: string;
  readonly threadUrl: string;
  readonly onTargetHandleChange: (v: string) => void;
  readonly onThreadUrlChange: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Stranger @Handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onTargetHandleChange}
          placeholder="@stranger_builder"
          value={p.targetHandle}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Intro Thread / Post URL (optional)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onThreadUrlChange}
          placeholder="https://x.com/handle/status/..."
          value={p.threadUrl}
        />
      </Field>
    </div>
  );
}

export function StrangerStepOneTwoCard(p: StepOneTwoProps) {
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          Step 1 &amp; 2 · Find Intro Thread &amp; Actually Read It
        </h3>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={p.searchIntroUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Find Intro Threads on X
        </a>
      </div>
      <StepOneTwoInputs
        onTargetHandleChange={p.onTargetHandleChange}
        onThreadUrlChange={p.onThreadUrlChange}
        targetHandle={p.targetHandle}
        threadUrl={p.threadUrl}
      />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          What They Actually Wrote (paste or 1-line note)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={p.onReadSummaryChange}
          placeholder="Paste their intro or jot down one concrete detail they mentioned..."
          rows={2}
          value={p.readSummary}
        />
      </Field>
      <CheckboxField
        checked={p.didReadFullPost}
        description="Anti-burst dwell rule: read to the end before opening your mouth."
        label="Step 2 complete: I read what this person wrote to the end"
        onCheckedChange={p.onDidReadChange}
      />
    </div>
  );
}

export function StrangerStepThreeCard(p: {
  readonly followIntentUrl: string;
  readonly cleanHandle: string;
  readonly didFollowFirst: boolean;
  readonly onDidFollowChange: (c: CheckedState) => void;
}) {
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">Step 3 · Follow First</h3>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={p.followIntentUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {p.cleanHandle.length > 0 ? `Open Follow @${p.cleanHandle} on X` : "Open Follow on X"}
        </a>
      </div>
      <CheckboxField
        checked={p.didFollowFirst}
        description="Follow before replying — unlocks Step 4 below."
        label="Step 3 complete: Followed first"
        onCheckedChange={p.onDidFollowChange}
      />
    </div>
  );
}
