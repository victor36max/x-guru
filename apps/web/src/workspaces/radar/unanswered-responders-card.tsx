import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../components/ui";

interface ResponderItem {
  readonly id: string;
  readonly handle: string;
  readonly note: string;
  readonly answered: boolean;
}

function ResponderRow({
  item,
  onToggle,
  onLoad,
}: {
  readonly item: ResponderItem;
  readonly onToggle: (id: string, answered: boolean) => void;
  readonly onLoad: (handle: string, note: string) => void;
}) {
  const handleChecked = useCallback(
    (c: CheckedState) => {
      onToggle(item.id, c === true);
    },
    [item.id, onToggle],
  );
  const handleLoad = useCallback(() => {
    onLoad(item.handle, item.note);
  }, [item.handle, item.note, onLoad]);

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5">
      <div className="min-w-0 flex-1">
        <CheckboxField
          checked={item.answered}
          className="flex items-start gap-2"
          description={item.note.length > 0 ? item.note : "No note added"}
          label={`@${item.handle}`}
          onCheckedChange={handleChecked}
        />
      </div>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleLoad}>
        Reply in 4-Step
      </Button>
    </li>
  );
}

function AddResponderFields({
  handleInput,
  noteInput,
  onHandleChange,
  onNoteChange,
}: {
  readonly handleInput: string;
  readonly noteInput: string;
  readonly onHandleChange: (v: string) => void;
  readonly onNoteChange: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Responder @Handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onHandleChange}
          placeholder="@maker_jane"
          value={handleInput}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>What they introduced</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onNoteChange}
          placeholder="Building a local-first CRM"
          value={noteInput}
        />
      </Field>
    </div>
  );
}

function AddResponderForm({
  onAddResponder,
}: {
  readonly onAddResponder: (handle: string, note: string) => void;
}) {
  const [handleInput, setHandleInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [responderError, setResponderError] = useState<string | null>(null);
  const handleAdd = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const handle = handleInput.trim().replace(/^@+/u, "");
      if (handle.length === 0) {
        setResponderError("Enter the responder's @handle.");
        return;
      }
      setResponderError(null);
      onAddResponder(handle, noteInput.trim());
      setHandleInput("");
      setNoteInput("");
    },
    [handleInput, noteInput, onAddResponder],
  );
  return (
    <form className={`${PORCELAIN_CARD} space-y-2.5 p-3`} onSubmit={handleAdd}>
      <AddResponderFields
        handleInput={handleInput}
        noteInput={noteInput}
        onHandleChange={setHandleInput}
        onNoteChange={setNoteInput}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button className={BTN_PRIMARY} type="submit">
          Add Responder
        </Button>
        {responderError === null ? null : (
          <span className="text-[12px] font-semibold text-[#b31623]" role="alert">
            {responderError}
          </span>
        )}
      </div>
    </form>
  );
}

function ResponderList({
  responders,
  onLoad,
  onToggle,
}: {
  readonly responders: readonly ResponderItem[];
  readonly onLoad: (handle: string, note: string) => void;
  readonly onToggle: (id: string, answered: boolean) => void;
}) {
  if (responders.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px] text-[#94a3b8]">
        No responders queued yet. After posting your &ldquo;Let&rsquo;s Connect&rdquo; room, add
        each person here and answer them through the 4-Step Flow.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {responders.map((item) => (
        <ResponderRow key={item.id} item={item} onLoad={onLoad} onToggle={onToggle} />
      ))}
    </ul>
  );
}

export function UnansweredRespondersCard({
  onLoadResponderIntoFlow,
}: {
  readonly onLoadResponderIntoFlow: (handle: string, note: string) => void;
}) {
  const [responders, setResponders] = useState<readonly ResponderItem[]>([]);
  const handleAdd = useCallback((handle: string, note: string) => {
    setResponders((prev) => [
      { id: `${handle}-${String(Date.now())}`, handle, note, answered: false },
      ...prev,
    ]);
  }, []);
  const handleToggle = useCallback((id: string, answered: boolean) => {
    setResponders((prev) => prev.map((item) => (item.id === id ? { ...item, answered } : item)));
  }, []);
  const unansweredCount = responders.filter((item) => !item.answered).length;

  return (
    <section
      aria-label="Unanswered responders checklist"
      className={`${ENAMEL_CARD} space-y-3 p-4`}
      data-testid="unanswered-responders-card"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">Unanswered-Responder Checklist</h3>
          <p className="text-[12px] text-[#94a3b8]">
            Track everyone who introduced themselves under your post so nobody goes unanswered.
          </p>
        </div>
        <span
          className="tnum shrink-0 whitespace-nowrap rounded-full border border-[#ffc20e] bg-[#080e24] px-2.5 py-0.5 text-[12px] font-bold text-[#ffe17d]"
          data-testid="unanswered-count"
        >
          {String(unansweredCount)} open
        </span>
      </div>
      <AddResponderForm onAddResponder={handleAdd} />
      <ResponderList
        onLoad={onLoadResponderIntoFlow}
        onToggle={handleToggle}
        responders={responders}
      />
    </section>
  );
}
