import type { CriticTriageBucket, CriticTriageResult } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";
import { type ReplyLogEntryDto, buildClientReplyIntentUrl } from "../../lib";

type TriageFilter = "all" | CriticTriageBucket;
const TRIAGE_FILTERS: readonly { readonly id: TriageFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "funny", label: "Funny" },
  { id: "precise", label: "Precise -> V2" },
  { id: "mute", label: "Muted" },
];

export function bucketStyle(bucket: CriticTriageBucket): string {
  if (bucket === "funny") {
    return "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]";
  }
  if (bucket === "precise") {
    return "border-[#b45309] bg-[#fffbeb] text-[#92400e]";
  }
  return "border-[#e21d2d] bg-[#fef2f2] text-[#7f1d1d]";
}

export function bucketTitle(bucket: CriticTriageBucket): string {
  if (bucket === "funny") {
    return "Funny -> Answer";
  }
  if (bucket === "precise") {
    return "Precise -> Send to V2 Backlog";
  }
  return "Troll -> Mute (0 cap cost)";
}

const FILTER_CHIP_CLASS =
  "cursor-pointer rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0f172a] transition-colors duration-150 hover:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] active:bg-[#e2e8f0] data-pressed:border-[#1e5bff] data-pressed:bg-[#1e5bff] data-pressed:text-white data-pressed:active:bg-[#1548cc]";

function FunnyReplyBox(p: {
  readonly funnyReplyDraft: string;
  readonly isPending: boolean;
  readonly onFunnyReplyChange: (v: string) => void;
  readonly onApplyFunny: () => void;
  readonly onCopyFunny: () => void;
}) {
  const funnyIntentUrl = useMemo(
    () => buildClientReplyIntentUrl(p.funnyReplyDraft),
    [p.funnyReplyDraft],
  );
  return (
    <div className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[#0f172a]">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Your Witty Human Reply</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onFunnyReplyChange}
          placeholder="Keep the thread warm with one sharp human line..."
          value={p.funnyReplyDraft}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button className={BTN_PRIMARY} disabled={p.isPending} onClick={p.onApplyFunny}>
          Log Funny Reply
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopyFunny}>
          Copy Reply
        </Button>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={funnyIntentUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open in X
        </a>
      </div>
    </div>
  );
}

function VerdictActionRow(p: {
  readonly showFunnyBox: boolean;
  readonly isPending: boolean;
  readonly onOverrideFunny: () => void;
  readonly onApplyPrecise: () => void;
  readonly onApplyMute: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {p.showFunnyBox ? null : (
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={p.isPending}
          onClick={p.onOverrideFunny}
        >
          Override: Answer as Funny
        </Button>
      )}
      <Button className={BTN_PRIMARY} disabled={p.isPending} onClick={p.onApplyPrecise}>
        Send Precise Objection to V2 Backlog
      </Button>
      <Button className={BTN_DANGER_PORCELAIN} disabled={p.isPending} onClick={p.onApplyMute}>
        Log Mute (Troll)
      </Button>
    </div>
  );
}

export function CriticVerdictBox(p: {
  readonly verdict: CriticTriageResult;
  readonly funnyReplyDraft: string;
  readonly isPending: boolean;
  readonly onFunnyReplyChange: (v: string) => void;
  readonly onApplyFunny: () => void;
  readonly onCopyFunny: () => void;
  readonly onApplyPrecise: () => void;
  readonly onApplyMute: () => void;
}) {
  const [overrideFunny, setOverrideFunny] = useState(false);
  const handleOverrideFunny = useCallback(() => {
    setOverrideFunny(true);
  }, []);
  const showFunnyBox = p.verdict.bucket === "funny" || overrideFunny;
  return (
    <div
      className={`space-y-3 rounded-[6px] border p-3.5 ${bucketStyle(p.verdict.bucket)}`}
      data-testid="critic-triage-verdict"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-bold">{bucketTitle(p.verdict.bucket)}</span>
        <span className="text-[12px] font-medium">{p.verdict.guidance}</span>
      </div>
      {showFunnyBox ? (
        <FunnyReplyBox
          funnyReplyDraft={p.funnyReplyDraft}
          isPending={p.isPending}
          onApplyFunny={p.onApplyFunny}
          onCopyFunny={p.onCopyFunny}
          onFunnyReplyChange={p.onFunnyReplyChange}
        />
      ) : null}
      <VerdictActionRow
        isPending={p.isPending}
        onApplyMute={p.onApplyMute}
        onApplyPrecise={p.onApplyPrecise}
        onOverrideFunny={handleOverrideFunny}
        showFunnyBox={showFunnyBox}
      />
    </div>
  );
}

function TriageLogRow({ item }: { readonly item: ReplyLogEntryDto }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px]">
      <div className="min-w-0 flex-1">
        <span className="font-bold text-[#0f172a]">@{item.targetHandle}</span>{" "}
        <span className="text-[#475569]">{item.replyBody}</span>
      </div>
      {item.criticTriageBucket === null ? null : (
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${bucketStyle(item.criticTriageBucket)}`}
        >
          {item.criticTriageBucket}
        </span>
      )}
    </li>
  );
}

function TriageFilterToggleGroup({
  filter,
  onSelect,
}: {
  readonly filter: TriageFilter;
  readonly onSelect: (next: TriageFilter) => void;
}) {
  const filterValue = useMemo<TriageFilter[]>(() => [filter], [filter]);
  const handleFilterChange = useCallback(
    (next: readonly TriageFilter[]) => {
      const selected = next.at(0);
      if (selected !== undefined) {
        onSelect(selected);
      }
    },
    [onSelect],
  );
  return (
    <ToggleGroup<TriageFilter>
      aria-label="Filter critic triage log"
      className="flex flex-wrap gap-1.5"
      deselectable={false}
      onValueChange={handleFilterChange}
      value={filterValue}
    >
      {TRIAGE_FILTERS.map((item) => (
        <Toggle key={item.id} className={FILTER_CHIP_CLASS} value={item.id}>
          {item.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export function TriageLogSection({
  triageItems,
}: {
  readonly triageItems: readonly ReplyLogEntryDto[];
}) {
  const [filter, setFilter] = useState<TriageFilter>("all");
  const visibleItems = useMemo(
    () =>
      filter === "all"
        ? triageItems
        : triageItems.filter((item) => item.criticTriageBucket === filter),
    [filter, triageItems],
  );
  return (
    <div className="space-y-2 border-t border-[#cbd5e1] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[12px] font-bold tracking-[0.03em] text-[#0f172a] uppercase">
          Recent Triage Log ({String(visibleItems.length)})
        </h3>
        <TriageFilterToggleGroup filter={filter} onSelect={setFilter} />
      </div>
      {visibleItems.length === 0 ? (
        <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#475569]">
          No triaged critic comments in this bucket yet.
        </p>
      ) : (
        <ul className="space-y-1.5" data-testid="critic-triage-log">
          {visibleItems.slice(0, 6).map((item) => (
            <TriageLogRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}
