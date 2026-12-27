import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_INPUT,
} from "../../components/ui";
import { queryKeys, upsertRadarCrm } from "../../lib";

export function useUpsertCrmMutation(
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

function useQuickAddDailyTarget() {
  const [handleInput, setHandleInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onReset = useCallback((handle: string) => {
    setHandleInput("");
    setNotesInput("");
    setErrorMessage(null);
    setSavedMessage(`Added @${handle} to your Daily 5-Reply Target List.`);
  }, []);
  const upsertMutation = useUpsertCrmMutation(onReset, setErrorMessage);
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const handle = handleInput.trim().replace(/^@+/u, "");
      if (handle.length === 0) {
        setErrorMessage("Enter a @handle to add to your Daily 5-Reply Target List.");
        return;
      }
      upsertMutation.mutate({
        handle,
        isMutual: false,
        isDailyReplyTarget: true,
        buildingWhatNotes: notesInput.trim(),
      });
    },
    [handleInput, notesInput, upsertMutation],
  );
  return {
    handleInput,
    setHandleInput,
    notesInput,
    setNotesInput,
    savedMessage,
    errorMessage,
    isPending: upsertMutation.isPending,
    handleSubmit,
  };
}

export function QuickAddDailyTargetForm() {
  const f = useQuickAddDailyTarget();
  return (
    <form
      className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] p-3 text-[#0f172a]"
      data-testid="daily-target-quick-add-form"
      onSubmit={f.handleSubmit}
    >
      <p className="text-[12px] font-bold text-[#0f172a]">Add Daily 5-Reply Target</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Target @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={f.setHandleInput}
            placeholder="@bigger_account"
            value={f.handleInput}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Topic / Note (optional)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={f.setNotesInput}
            placeholder="e.g. Local-first tools"
            value={f.notesInput}
          />
        </Field>
      </div>
      <div>
        <Button className={BTN_PRIMARY} disabled={f.isPending} type="submit">
          {f.isPending ? "Adding…" : "Add Daily Target"}
        </Button>
      </div>
      <FormStatusLine
        errorMessage={f.errorMessage}
        idleMessage="Pick 5 bigger accounts in your 3 topics and leave 1 real standalone reply on each."
        savedMessage={f.savedMessage}
      />
    </form>
  );
}
