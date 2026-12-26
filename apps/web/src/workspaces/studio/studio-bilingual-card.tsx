import { useMutation } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
  SWITCH_THUMB,
  SWITCH_TRACK,
  SelectField,
  type SelectOption,
} from "../../components/ui";
import {
  type BilingualCleanResponseDto,
  type WordDiffSegmentDto,
  cleanBilingualDraft,
} from "../../lib";

const SOURCE_LANGUAGE_OPTIONS: SelectOption[] = [
  { value: "auto", label: "Auto-detect bilingual / rough note" },
  { value: "zh", label: "Chinese -> Plain Human English" },
  { value: "es", label: "Spanish -> Plain Human English" },
  { value: "ru", label: "Russian -> Plain Human English" },
  { value: "ja", label: "Japanese -> Plain Human English" },
  { value: "en-rough", label: "Rough English Brain-Dump" },
];

function WordDiffViewer({ segments }: { readonly segments: readonly WordDiffSegmentDto[] }) {
  return (
    <div
      className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[14px] leading-[1.65] text-[#0f172a]"
      data-testid="bilingual-word-diff"
    >
      {segments.map((seg, idx) => {
        if (seg.kind === "removed") {
          return (
            <span
              key={`rem-${String(idx)}-${seg.text}`}
              className="mx-0.5 rounded-[3px] bg-[#fef2f2] px-1 text-[#b31623] line-through"
            >
              {seg.text}
            </span>
          );
        }
        if (seg.kind === "added") {
          return (
            <span
              key={`add-${String(idx)}-${seg.text}`}
              className="mx-0.5 rounded-[3px] bg-[#ecfdf1] px-1 font-semibold text-[#125c28]"
            >
              {seg.text}
            </span>
          );
        }
        return <span key={`eq-${String(idx)}-${seg.text}`}>{` ${seg.text} `}</span>;
      })}
    </div>
  );
}

function BilingualResultBlock({ result }: { readonly result: BilingualCleanResponseDto }) {
  return (
    <div className="space-y-3 border-t border-[#cbd5e1] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="font-bold text-[#0f172a]">
          Word-Level Diff ({String(result.changesCount)} edit{result.changesCount === 1 ? "" : "s"})
        </span>
        <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
          {result.mode === "byok_llm" ? "BYOK Sharpened" : "Offline Deterministic"}
        </span>
      </div>
      <WordDiffViewer segments={result.wordDiff} />
      {result.preservedHumanMarkers.length > 0 ? (
        <p className="text-[12px] font-medium text-[#125c28]">
          Human voice preserved: {result.preservedHumanMarkers.join(" · ")}
        </p>
      ) : null}
      {result.notes.map((note) => (
        <p key={note} className="text-[12px] text-[#475569]">
          {note}
        </p>
      ))}
    </div>
  );
}

interface BilingualControlsProps {
  readonly sourceLanguage: string;
  readonly hasByokConfigured: boolean;
  readonly useByok: boolean;
  readonly onSelectLang: (v: string | null) => void;
  readonly onToggleByok: (v: boolean) => void;
}

function BilingualControlsRow(p: BilingualControlsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SelectField
        items={SOURCE_LANGUAGE_OPTIONS}
        label="Source Language"
        onValueChange={p.onSelectLang}
        value={p.sourceLanguage}
      />
      <div className="flex items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5">
        <div>
          <p className="text-[12px] font-bold text-[#0f172a]">Optional BYOK LLM</p>
          <p className="text-[11px] text-[#475569]">
            {p.hasByokConfigured
              ? "BYOK configured — toggle ON for translation"
              : "Offline deterministic diff (configure BYOK in Settings)"}
          </p>
        </div>
        <Switch
          aria-label="Use BYOK LLM for bilingual cleaning"
          checked={p.hasByokConfigured && p.useByok}
          className={SWITCH_TRACK}
          disabled={!p.hasByokConfigured}
          onCheckedChange={p.onToggleByok}
        >
          <SwitchThumb className={SWITCH_THUMB} />
        </Switch>
      </div>
    </div>
  );
}

interface BilingualActionsProps {
  readonly isPending: boolean;
  readonly rawEmpty: boolean;
  readonly hasResult: boolean;
  readonly onClean: () => void;
  readonly onApply: () => void;
}

function BilingualActionsRow(p: BilingualActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={p.isPending || p.rawEmpty} onClick={p.onClean}>
        {p.isPending ? "Cleaning…" : "Sharpen to Plain English"}
      </Button>
      {p.hasResult ? (
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onApply}>
          Apply Cleaned Copy to Composer
        </Button>
      ) : null}
    </div>
  );
}

function useBilingualCleanState(hasByokConfigured: boolean) {
  const [rawText, setRawText] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [useByok, setUseByok] = useState(false);
  const [result, setResult] = useState<BilingualCleanResponseDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cleanMutation = useMutation({
    mutationFn: () =>
      cleanBilingualDraft({
        rawText,
        sourceLanguage,
        stripHashtags: true,
        useByok: hasByokConfigured && useByok,
      }),
    onSuccess: (res) => {
      setResult(res);
      setErrorMessage(null);
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not clean draft.");
    },
  });
  const onSelectLang = useCallback((next: string | null) => {
    if (next !== null) {
      setSourceLanguage(next);
    }
  }, []);
  const handleClean = useCallback(() => {
    if (rawText.trim().length === 0) {
      setErrorMessage("Paste a rough note or bilingual draft to sharpen.");
      return;
    }
    setErrorMessage(null);
    cleanMutation.mutate();
  }, [cleanMutation, rawText]);
  return {
    rawText,
    setRawText,
    sourceLanguage,
    useByok,
    setUseByok,
    result,
    errorMessage,
    isPending: cleanMutation.isPending,
    onSelectLang,
    handleClean,
  };
}

interface BilingualCleanerProps {
  readonly hasByokConfigured: boolean;
  readonly onApplyCleanedText: (cleanedText: string) => void;
}

function BilingualCardHeader() {
  return (
    <div className="border-b border-[#cbd5e1] px-5 py-4">
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        Bilingual / Rough-Note &rarr; Plain Human English Cleaner
      </h2>
      <p className="mt-0.5 text-[12px] text-[#475569]">
        Text-only human voice cleaner (zero audio/voice). Strips corporate AI clichés and hashtags
        while showing a word-level diff.
      </p>
    </div>
  );
}

export function BilingualCleanerCard({
  hasByokConfigured,
  onApplyCleanedText,
}: BilingualCleanerProps) {
  const s = useBilingualCleanState(hasByokConfigured);
  const handleApply = useCallback(() => {
    if (s.result !== null) {
      onApplyCleanedText(s.result.cleanedText);
    }
  }, [onApplyCleanedText, s.result]);

  return (
    <section className={PORCELAIN_CARD} data-testid="bilingual-cleaner-card">
      <BilingualCardHeader />
      <div className="space-y-4 p-5">
        <BilingualControlsRow
          hasByokConfigured={hasByokConfigured}
          onSelectLang={s.onSelectLang}
          onToggleByok={s.setUseByok}
          sourceLanguage={s.sourceLanguage}
          useByok={s.useByok}
        />
        <Field className="space-y-1.5" name="bilingualRawText">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Rough Note or Bilingual Text</FieldLabel>
          <Textarea
            className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
            onValueChange={s.setRawText}
            placeholder="Paste rough notes, bilingual sentences, or stiff prose (e.g., 'In today's fast-paced world, let's dive into why i spent $12 on coffee #growth 🚀')"
            rows={5}
            value={s.rawText}
          />
        </Field>
        {s.errorMessage === null ? null : (
          <p className="text-[12px] font-semibold text-[#b31623]" role="alert">
            {s.errorMessage}
          </p>
        )}
        <BilingualActionsRow
          hasResult={s.result !== null}
          isPending={s.isPending}
          onApply={handleApply}
          onClean={s.handleClean}
          rawEmpty={s.rawText.trim().length === 0}
        />
        {s.result === null ? null : <BilingualResultBlock result={s.result} />}
      </div>
    </section>
  );
}
