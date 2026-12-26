import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_INPUT,
} from "../../components/ui";
import { type AudienceCrmContactDto, queryKeys, upsertRadarCrm } from "../../lib";

function DailyTargetRow({
  target,
  repliedToday,
  onReply,
}: {
  readonly target: AudienceCrmContactDto;
  readonly repliedToday: boolean;
  readonly onReply: (handle: string, isMutual: boolean) => void;
}) {
  const handleReplyClick = useCallback(() => {
    onReply(target.handle, target.isMutual);
  }, [onReply, target.handle, target.isMutual]);

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-bold text-[#0f172a]">@{target.handle}</span>
          {target.isMutual ? (
            <span className="rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1548cc]">
              4x Mutual
            </span>
          ) : null}
          {repliedToday ? (
            <span className="rounded-full border border-[#22b14c] bg-[#f0fdf4] px-2 py-0.5 text-[10px] font-bold text-[#14532d]">
              Replied today
            </span>
          ) : null}
        </div>
        {target.buildingWhatNotes.length > 0 ? (
          <p className="truncate text-[12px] text-[#475569]">{target.buildingWhatNotes}</p>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleReplyClick}>
          Reply
        </Button>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={`https://x.com/${encodeURIComponent(target.handle)}`}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open X
        </a>
      </div>
    </li>
  );
}

interface DailyTargetsCardProps {
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly repliedHandleSet: ReadonlySet<string>;
  readonly onReplyToHandle: (handle: string, isMutual: boolean) => void;
}

export function DailyTargetsCard({
  dailyTargets,
  repliedHandleSet,
  onReplyToHandle,
}: DailyTargetsCardProps) {
  const dailyTargetsDone = useMemo(
    () => dailyTargets.filter((t) => repliedHandleSet.has(t.handle.toLowerCase())).length,
    [dailyTargets, repliedHandleSet],
  );
  return (
    <section
      aria-label="Daily 5-reply target list"
      className={`${ENAMEL_CARD} space-y-3 p-4`}
      data-testid="daily-5-targets-card"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">
            Daily 5-Reply Target List (Ch 15)
          </h3>
          <p className="text-[12px] text-[#94a3b8]">
            Once a day: five real standalone replies under bigger accounts in your 3 topics.
          </p>
        </div>
        <span
          className="tnum shrink-0 whitespace-nowrap text-[18px] font-bold text-[#f8fafc]"
          data-testid="daily-targets-progress"
        >
          {String(dailyTargetsDone)} / 5
        </span>
      </div>
      {dailyTargets.length === 0 ? (
        <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px] text-[#94a3b8]">
          No daily target accounts added yet. Add 5 bigger accounts in your 3 topics below.
        </p>
      ) : (
        <ul className="space-y-2">
          {dailyTargets.map((target) => (
            <DailyTargetRow
              key={target.id}
              onReply={onReplyToHandle}
              repliedToday={repliedHandleSet.has(target.handle.toLowerCase())}
              target={target}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function AddCrmFields(p: {
  readonly newHandle: string;
  readonly newNotes: string;
  readonly newIsMutual: boolean;
  readonly newIsTarget: boolean;
  readonly onHandleChange: (v: string) => void;
  readonly onNotesChange: (v: string) => void;
  readonly onMutualChange: (c: CheckedState) => void;
  readonly onTargetChange: (c: CheckedState) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Person @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onHandleChange}
            placeholder="@regular_name"
            value={p.newHandle}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>What They Are Building</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onNotesChange}
            placeholder="e.g. Shipping a SQLite sync tool"
            value={p.newNotes}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <CheckboxField
          checked={p.newIsMutual}
          className="flex items-center gap-2"
          label="Mutual follower (4x)"
          onCheckedChange={p.onMutualChange}
        />
        <CheckboxField
          checked={p.newIsTarget}
          className="flex items-center gap-2"
          label="Daily 5-Reply target"
          onCheckedChange={p.onTargetChange}
        />
      </div>
    </>
  );
}

interface AddCrmContactFormProps {
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly onSaved: (m: string | null) => void;
  readonly onError: (m: string | null) => void;
}

function useUpsertCrmMutation(
  onSuccessReset: (handle: string) => void,
  onError: (m: string | null) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: upsertRadarCrm,
    onSuccess: (res) => {
      onSuccessReset(res.contact.handle);
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save contact.");
    },
  });
}

function useAddCrmForm(onSaved: (m: string | null) => void, onError: (m: string | null) => void) {
  const [newHandle, setNewHandle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newIsMutual, setNewIsMutual] = useState(false);
  const [newIsTarget, setNewIsTarget] = useState(true);
  const onReset = useCallback(
    (handle: string) => {
      setNewHandle("");
      setNewNotes("");
      onError(null);
      onSaved(`Saved @${handle} to your Audience CRM.`);
    },
    [onError, onSaved],
  );
  const upsertMutation = useUpsertCrmMutation(onReset, onError);
  const onMutualChange = useCallback((c: CheckedState) => {
    setNewIsMutual(c === true);
  }, []);
  const onTargetChange = useCallback((c: CheckedState) => {
    setNewIsTarget(c === true);
  }, []);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const handle = newHandle.trim().replace(/^@+/u, "");
      if (handle.length === 0) {
        onError("Enter a @handle to add to your targets or Audience CRM.");
        return;
      }
      const notes = newNotes.trim();
      upsertMutation.mutate({
        handle,
        isMutual: newIsMutual,
        isDailyReplyTarget: newIsTarget,
        buildingWhatNotes: notes,
      });
    },
    [newHandle, newIsMutual, newIsTarget, newNotes, onError, upsertMutation],
  );
  return {
    fields: { newHandle, newNotes, newIsMutual, newIsTarget },
    setNewHandle,
    setNewNotes,
    isPending: upsertMutation.isPending,
    onMutualChange,
    onTargetChange,
    onSubmit,
  };
}

export function AddCrmContactForm({
  savedMessage,
  errorMessage,
  onSaved,
  onError,
}: AddCrmContactFormProps) {
  const f = useAddCrmForm(onSaved, onError);
  return (
    <form
      className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
      onSubmit={f.onSubmit}
    >
      <p className="text-[12px] font-bold text-[#0f172a]">
        Add / Update Person (Targets &amp; CRM)
      </p>
      <AddCrmFields
        newHandle={f.fields.newHandle}
        newIsMutual={f.fields.newIsMutual}
        newIsTarget={f.fields.newIsTarget}
        newNotes={f.fields.newNotes}
        onHandleChange={f.setNewHandle}
        onMutualChange={f.onMutualChange}
        onNotesChange={f.setNewNotes}
        onTargetChange={f.onTargetChange}
      />
      <div>
        <Button className={BTN_PRIMARY} disabled={f.isPending} type="submit">
          {f.isPending ? "Saving…" : "Save to Audience CRM"}
        </Button>
      </div>
      <FormStatusLine
        errorMessage={errorMessage}
        idleMessage="A crowd is made of views. An audience is made of names."
        savedMessage={savedMessage}
      />
    </form>
  );
}
