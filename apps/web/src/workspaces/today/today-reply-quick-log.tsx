import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useId, useState } from "react";
import { BTN_PRIMARY, CheckboxField, ChevronDownIcon, PORCELAIN_INPUT } from "../../components/ui";
import type { LogQuickReplyPayload } from "../../lib";

interface QuickReplyFormBodyProps {
  readonly handle: string;
  readonly onHandleChange: (v: string) => void;
  readonly replyBody: string;
  readonly onReplyBodyChange: (v: string) => void;
  readonly displayedError: string | null;
  readonly isPending: boolean;
  readonly isBrakeLocked: boolean;
  readonly frictionAlertId: string | undefined;
  readonly onSubmit: (e: SyntheticEvent<HTMLFormElement>) => void;
}

function QuickReplyFormBody(p: QuickReplyFormBodyProps) {
  return (
    <form className="space-y-2.5" onSubmit={p.onSubmit}>
      <Field>
        <FieldLabel className="mb-1 block text-[11px] font-semibold text-[#94a3b8]">
          Target @handle
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.isPending}
          onValueChange={p.onHandleChange}
          placeholder="@builder"
          value={p.handle}
        />
      </Field>
      <Field invalid={p.displayedError !== null}>
        <FieldLabel className="mb-1 block text-[11px] font-semibold text-[#94a3b8]">
          Reply text (logged locally)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.isPending}
          onValueChange={p.onReplyBodyChange}
          placeholder="What are you building this week?"
          value={p.replyBody}
        />
        {p.displayedError === null ? null : (
          <FieldError className="mt-1 text-[12px] font-semibold text-[#fcc2c7]" match>
            {p.displayedError}
          </FieldError>
        )}
      </Field>
      <Button
        aria-describedby={p.frictionAlertId}
        className={BTN_PRIMARY}
        disabled={p.isPending || p.isBrakeLocked}
        focusableWhenDisabled
        type="submit"
      >
        Log Reply
      </Button>
    </form>
  );
}

function FrictionBrakeBox({
  frictionAlertId,
  overrideConfirmed,
  isPending,
  onOverrideChange,
}: {
  readonly frictionAlertId: string;
  readonly overrideConfirmed: boolean;
  readonly isPending: boolean;
  readonly onOverrideChange: (next: boolean | "indeterminate") => void;
}) {
  return (
    <div className="mb-2.5 space-y-2">
      <p className="text-[12px] font-semibold text-[#fcc2c7]" id={frictionAlertId} role="alert">
        Hard cap (80/80) reached. Stop replying today to avoid X&apos;s anti-spam shadowban.
      </p>
      <CheckboxField
        checked={overrideConfirmed}
        className="flex items-start gap-2.5 rounded-[6px] border border-[#e21d2d]/60 bg-[#111b3e] p-2.5"
        disabled={isPending}
        label="Override 80/80 brake — I accept anti-shadowban risk for this reply"
        onCheckedChange={onOverrideChange}
        surface="enamel"
      />
    </div>
  );
}

export interface QuickOfflineReplyLogProps {
  readonly isFriction: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onLogReply: (payload: LogQuickReplyPayload) => void;
}

function useQuickReplyLogState(p: QuickOfflineReplyLogProps) {
  const [handle, setHandle] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const isBrakeLocked = p.isFriction && !overrideConfirmed;
  const onOverrideChange = useCallback((next: boolean | "indeterminate") => {
    setOverrideConfirmed(next === true);
  }, []);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (isBrakeLocked) {
        return;
      }
      const cleanHandle = handle.trim().replace(/^@+/u, "");
      const cleanBody = replyBody.trim();
      if (cleanHandle.length === 0 || cleanBody.length === 0) {
        setLocalError("Enter both a @handle and the reply you posted.");
        return;
      }
      setLocalError(null);
      p.onLogReply({ targetHandle: cleanHandle, replyBody: cleanBody });
      setHandle("");
      setReplyBody("");
      setOverrideConfirmed(false);
    },
    [handle, isBrakeLocked, p, replyBody],
  );
  return {
    handle,
    setHandle,
    replyBody,
    setReplyBody,
    localError,
    overrideConfirmed,
    isBrakeLocked,
    onOverrideChange,
    onSubmit,
  };
}

export function QuickOfflineReplyLog(p: QuickOfflineReplyLogProps) {
  const s = useQuickReplyLogState(p);
  const frictionAlertId = useId();
  return (
    <Collapsible className="mt-3 rounded-[6px] border border-[#24345e] bg-[#080e24]">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-[12px] font-semibold text-[#dbe4f5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
        <span>Log offline reply (+1 to cap &amp; pace)</span>
        <ChevronDownIcon className="h-3.5 w-3.5 text-[#94a3b8]" />
      </CollapsibleTrigger>
      <CollapsiblePanel className="border-t border-[#24345e] p-3">
        {p.isFriction ? (
          <FrictionBrakeBox
            frictionAlertId={frictionAlertId}
            isPending={p.isPending}
            onOverrideChange={s.onOverrideChange}
            overrideConfirmed={s.overrideConfirmed}
          />
        ) : null}
        <QuickReplyFormBody
          displayedError={s.localError ?? p.errorMessage}
          frictionAlertId={p.isFriction ? frictionAlertId : undefined}
          handle={s.handle}
          isBrakeLocked={s.isBrakeLocked}
          isPending={p.isPending}
          onHandleChange={s.setHandle}
          onReplyBodyChange={s.setReplyBody}
          onSubmit={s.onSubmit}
          replyBody={s.replyBody}
        />
      </CollapsiblePanel>
    </Collapsible>
  );
}
