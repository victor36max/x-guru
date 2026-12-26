import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityWindow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PlusIcon,
  TrashIcon,
} from "../../components/ui";
import { type AccountProfileDto, patchProfile, queryKeys } from "../../lib";

const QUICK_PRESETS: readonly AvailabilityWindow[] = [
  { label: "Morning Sprint", startTime: "08:00", durationMinutes: 120 },
  { label: "Lunch Block", startTime: "12:30", durationMinutes: 120 },
  { label: "Evening Block", startTime: "19:00", durationMinutes: 120 },
];

function WindowRow({
  item,
  onRemove,
}: {
  readonly item: AvailabilityWindow;
  readonly onRemove: (startTime: string, label: string) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(item.startTime, item.label);
  }, [item.label, item.startTime, onRemove]);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white px-4 py-3">
      <div>
        <p className="text-[14px] font-bold text-[#0f172a]">{item.label}</p>
        <p className="tnum text-[12px] text-[#475569]">
          Starts at {item.startTime} · {String(item.durationMinutes)} minutes free to answer early
          replies
        </p>
      </div>
      <Button
        aria-label={`Remove ${item.label}`}
        className={BTN_DANGER_PORCELAIN}
        onClick={handleRemove}
      >
        <TrashIcon className="h-3.5 w-3.5" />
        <span>Remove</span>
      </Button>
    </li>
  );
}

function PresetButton({
  preset,
  onAdd,
}: {
  readonly preset: AvailabilityWindow;
  readonly onAdd: (preset: AvailabilityWindow) => void;
}) {
  const handleClick = useCallback(() => {
    onAdd(preset);
  }, [onAdd, preset]);
  return (
    <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleClick}>
      <PlusIcon className="h-3.5 w-3.5" />
      <span>{`${preset.label} (${preset.startTime})`}</span>
    </Button>
  );
}

function CustomWindowForm(props: {
  readonly label: string;
  readonly startTime: string;
  readonly onLabelChange: (v: string) => void;
  readonly onStartTimeChange: (v: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}) {
  return (
    <form
      className="grid grid-cols-1 items-end gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4 sm:grid-cols-[minmax(0,1fr)_140px_auto]"
      onSubmit={props.onSubmit}
    >
      <Field className="space-y-1" name="windowLabel">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Window Label</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={props.onLabelChange}
          placeholder="e.g., Post-Standup Window"
          value={props.label}
        />
      </Field>
      <Field className="space-y-1" name="windowStartTime">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Start Time</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          onValueChange={props.onStartTimeChange}
          type="time"
          value={props.startTime}
        />
      </Field>
      <Button className={BTN_PORCELAIN_SECONDARY} type="submit">
        <PlusIcon className="h-3.5 w-3.5" />
        <span>Add 2h Window</span>
      </Button>
    </form>
  );
}

function useSaveWindowsMutation(
  setSavedNotice: (v: string | null) => void,
  setErrorMessage: (v: string | null) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nextWindows: readonly AvailabilityWindow[]) =>
      patchProfile({ availabilityWindowsJson: nextWindows }),
    onSuccess: () => {
      setSavedNotice("2-Hour Availability Windows saved.");
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
    onError: (err) => {
      setSavedNotice(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save availability windows.");
    },
  });
}

function WindowsBody(props: {
  readonly windows: readonly AvailabilityWindow[];
  readonly label: string;
  readonly startTime: string;
  readonly onLabelChange: (v: string) => void;
  readonly onStartTimeChange: (v: string) => void;
  readonly onAddPreset: (p: AvailabilityWindow) => void;
  readonly onRemove: (t: string, l: string) => void;
  readonly onAddCustom: (e: SyntheticEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap gap-2">
        {QUICK_PRESETS.map((preset) => (
          <PresetButton key={preset.label} onAdd={props.onAddPreset} preset={preset} />
        ))}
      </div>
      {props.windows.length === 0 ? (
        <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
          No 2-hour windows configured yet. Pick a preset above or add a custom daily window.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {props.windows.map((item) => (
            <WindowRow
              key={`${item.label}-${item.startTime}`}
              item={item}
              onRemove={props.onRemove}
            />
          ))}
        </ul>
      )}
      <CustomWindowForm
        label={props.label}
        onLabelChange={props.onLabelChange}
        onStartTimeChange={props.onStartTimeChange}
        onSubmit={props.onAddCustom}
        startTime={props.startTime}
      />
      <FieldDescription className={FIELD_DESC_PORCELAIN}>
        Every window defaults to 120 minutes to cover the full 2-hour small-account audition window.
      </FieldDescription>
    </div>
  );
}

function appendUniquePreset(
  prev: readonly AvailabilityWindow[],
  preset: AvailabilityWindow,
): readonly AvailabilityWindow[] {
  return prev.some((w) => w.startTime === preset.startTime && w.label === preset.label)
    ? prev
    : [...prev, preset];
}

function filterOutWindow(
  prev: readonly AvailabilityWindow[],
  targetTime: string,
  targetLabel: string,
): readonly AvailabilityWindow[] {
  return prev.filter((w) => !(w.startTime === targetTime && w.label === targetLabel));
}

function useWindowsListState(initialWindows: readonly AvailabilityWindow[]) {
  const [windows, setWindows] = useState<readonly AvailabilityWindow[]>(initialWindows);
  const [label, setLabel] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearMessages = useCallback(() => {
    setSavedNotice(null);
    setErrorMessage(null);
  }, []);
  return {
    windows,
    setWindows,
    label,
    setLabel,
    startTime,
    setStartTime,
    savedNotice,
    setSavedNotice,
    errorMessage,
    setErrorMessage,
    clearMessages,
  };
}

function useWindowsHandlers(initialWindows: readonly AvailabilityWindow[]) {
  const st = useWindowsListState(initialWindows);
  const mutation = useSaveWindowsMutation(st.setSavedNotice, st.setErrorMessage);

  const onAddPreset = useCallback(
    (preset: AvailabilityWindow) => {
      st.clearMessages();
      st.setWindows((prev) => appendUniquePreset(prev, preset));
    },
    [st],
  );
  const onRemove = useCallback(
    (t: string, l: string) => {
      st.setSavedNotice(null);
      st.setWindows((prev) => filterOutWindow(prev, t, l));
    },
    [st],
  );
  const onAddCustom = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = st.label.trim();
      if (trimmed.length === 0 || !/^\d{2}:\d{2}$/u.test(st.startTime)) {
        st.setErrorMessage("Enter a clear window label and HH:MM start time.");
        return;
      }
      st.clearMessages();
      st.setWindows((prev) => [
        ...prev,
        { label: trimmed, startTime: st.startTime, durationMinutes: 120 },
      ]);
      st.setLabel("");
    },
    [st],
  );
  const onSave = useCallback(() => {
    st.clearMessages();
    mutation.mutate(st.windows);
  }, [mutation, st]);
  return { ...st, isPending: mutation.isPending, onAddPreset, onRemove, onAddCustom, onSave };
}

export function SettingsWindowsSection({ profile }: { readonly profile: AccountProfileDto }) {
  const s = useWindowsHandlers(profile.availabilityWindowsJson);
  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          2-Hour Daily Availability Windows (Ch 24)
        </h2>
        <p className="mt-0.5 max-w-[70ch] text-[13px] leading-[1.5] text-[#475569]">
          Post only when you will actually be free for the next 2 hours to answer early replies.
          Zero fake &ldquo;best time to post&rdquo; heatmaps.
        </p>
      </div>
      <WindowsBody
        label={s.label}
        onAddCustom={s.onAddCustom}
        onAddPreset={s.onAddPreset}
        onLabelChange={s.setLabel}
        onRemove={s.onRemove}
        onStartTimeChange={s.setStartTime}
        startTime={s.startTime}
        windows={s.windows}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={s.errorMessage}
          idleMessage={`${String(s.windows.length)} ${s.windows.length === 1 ? "window" : "windows"} staged`}
          savedMessage={s.savedNotice}
        />
        <Button className={BTN_PRIMARY} disabled={s.isPending} onClick={s.onSave}>
          {s.isPending ? "Saving…" : "Save Availability Windows"}
        </Button>
      </div>
    </section>
  );
}
