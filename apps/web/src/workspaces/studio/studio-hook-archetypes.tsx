import {
  HOOK_ARCHETYPES,
  type HookArchetype,
  type HookArchetypeId,
  fillHookFrame,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
  type SelectOption,
} from "../../components/ui";

const ARCHETYPE_OPTIONS: SelectOption<HookArchetypeId>[] = HOOK_ARCHETYPES.map((a) => ({
  value: a.id,
  label: `${String(a.number)}. ${a.name}${a.exampleViews === null ? "" : ` (${a.exampleViews})`}`,
}));

const isArchetypeId = (v: string): v is HookArchetypeId =>
  HOOK_ARCHETYPES.some((item) => item.id === v);

interface BlankInputProps {
  readonly index: number;
  readonly value: string;
  readonly onChangeBlank: (index: number, val: string) => void;
}

function ArchetypeBlankInput({ index, value, onChangeBlank }: BlankInputProps) {
  const handleChange = useCallback(
    (next: string) => {
      onChangeBlank(index, next);
    },
    [index, onChangeBlank],
  );
  return (
    <Field className="space-y-1" name={`archetypeBlank${String(index)}`}>
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{`Blank #${String(index + 1)}`}</FieldLabel>
      <Input
        className={PORCELAIN_INPUT}
        onValueChange={handleChange}
        placeholder={`Fill blank ${String(index + 1)}…`}
        value={value}
      />
    </Field>
  );
}

interface ArchetypeFrameBodyProps {
  readonly archetype: HookArchetype;
  readonly blanks: readonly string[];
  readonly filledPreview: string;
  readonly onSelectArchetype: (v: string | null) => void;
  readonly onChangeBlank: (idx: number, val: string) => void;
  readonly onInsert: () => void;
}

function ArchetypeFrameBody(p: ArchetypeFrameBodyProps) {
  const blankIndices = useMemo(
    () => Array.from({ length: p.archetype.blankCount }, (_, idx) => idx),
    [p.archetype.blankCount],
  );
  return (
    <div className="space-y-4 p-5">
      <SelectField
        items={ARCHETYPE_OPTIONS}
        label="Hook Archetype"
        onValueChange={p.onSelectArchetype}
        value={p.archetype.id}
      />
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[12px]">
        <p className="font-semibold text-[#0f172a]">{p.archetype.description}</p>
        <p className="mt-1 text-[#475569]">
          Example: &ldquo;{p.archetype.example}&rdquo;
          {p.archetype.exampleViews === null ? "" : ` (${p.archetype.exampleViews} views)`}
        </p>
        <p className="mt-1 font-medium text-[#1548cc]">Frame: {p.archetype.frame}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {blankIndices.map((idx) => (
          <ArchetypeBlankInput
            key={`${p.archetype.id}-${String(idx)}`}
            index={idx}
            onChangeBlank={p.onChangeBlank}
            value={p.blanks[idx] ?? ""}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#1e5bff] bg-[#eff4ff] px-3.5 py-2.5">
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-[#0f172a]">{p.filledPreview}</p>
        <Button className={BTN_PRIMARY} onClick={p.onInsert}>
          Insert into Hook Slot
        </Button>
      </div>
    </div>
  );
}

interface ArchetypeFrameBuilderProps {
  readonly onInsertHook: (text: string, archetypeId: HookArchetypeId) => void;
}

export function ArchetypeFrameBuilder({ onInsertHook }: ArchetypeFrameBuilderProps) {
  const [selectedId, setSelectedId] = useState<HookArchetypeId>("uncomfortable_number");
  const [blanks, setBlanks] = useState<readonly string[]>(["", "", "", ""]);
  const archetype = HOOK_ARCHETYPES.find((a) => a.id === selectedId) ?? HOOK_ARCHETYPES[0];
  const activeId = archetype?.id ?? "uncomfortable_number";
  const blankCount = archetype?.blankCount ?? 0;

  const onSelectArchetype = useCallback((next: string | null) => {
    if (next !== null && isArchetypeId(next)) {
      setSelectedId(next);
      setBlanks(["", "", "", ""]);
    }
  }, []);
  const onChangeBlank = useCallback((idx: number, val: string) => {
    setBlanks((prev) => prev.map((item, i) => (i === idx ? val : item)));
  }, []);
  const filledPreview = useMemo(
    () => fillHookFrame(activeId, blanks.slice(0, blankCount)),
    [activeId, blankCount, blanks],
  );
  const handleInsert = useCallback(() => {
    onInsertHook(filledPreview, activeId);
  }, [activeId, filledPreview, onInsertHook]);

  if (archetype === undefined) {
    return null;
  }
  return (
    <section className={PORCELAIN_CARD} data-testid="archetype-frame-builder">
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          8-Archetype Fill-in-the-Blank Frames (Ch 8)
        </h3>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          Pick an archetype, fill concrete words, and send into your next open hook slot.
        </p>
      </div>
      <ArchetypeFrameBody
        archetype={archetype}
        blanks={blanks}
        filledPreview={filledPreview}
        onChangeBlank={onChangeBlank}
        onInsert={handleInsert}
        onSelectArchetype={onSelectArchetype}
      />
    </section>
  );
}
