import type { PostStarter } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";
import type { StoryDto } from "../../lib";

interface StarterBlankInputProps {
  readonly index: number;
  readonly value: string;
  readonly onChange: (idx: number, val: string) => void;
}

function StarterBlankInput({ index, value, onChange }: StarterBlankInputProps) {
  const handleChange = useCallback(
    (next: string) => {
      onChange(index, next);
    },
    [index, onChange],
  );
  return (
    <Field className="space-y-1" name={`starterBlank${String(index)}`}>
      <FieldLabel
        className={FIELD_LABEL_PORCELAIN}
      >{`Starter Blank #${String(index + 1)}`}</FieldLabel>
      <Input
        className={PORCELAIN_INPUT}
        onValueChange={handleChange}
        placeholder="Concrete detail, price, or noun…"
        value={value}
      />
    </Field>
  );
}

interface StorySuggestionButtonProps {
  readonly story: StoryDto;
  readonly selected: boolean;
  readonly onPick: (story: StoryDto) => void;
}

function StorySuggestionButton({ story, selected, onPick }: StorySuggestionButtonProps) {
  const handlePick = useCallback(() => {
    onPick(story);
  }, [onPick, story]);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-bold text-[#0f172a]">{story.title}</p>
        <p className="truncate text-[11px] text-[#475569]">
          {story.sharpDetail} · Only-I-know: {story.onlyIKnowFact}
        </p>
      </div>
      <Button
        aria-pressed={selected}
        className={selected ? BTN_PRIMARY : BTN_PORCELAIN_SECONDARY}
        onClick={handlePick}
      >
        {selected ? "Attached" : "Attach Story"}
      </Button>
    </li>
  );
}

interface StorySuggestionsListProps {
  readonly stories: readonly StoryDto[];
  readonly attachedStoryId: string | null;
  readonly activePillarsLabel: string;
  readonly onPickStory: (story: StoryDto) => void;
}

function StorySuggestionsList(p: StorySuggestionsListProps) {
  return (
    <div className="space-y-2 border-t border-[#cbd5e1] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-bold text-[#0f172a]">
          Story Bank Suggestions ({String(p.stories.length)})
        </p>
        {p.activePillarsLabel.length === 0 ? null : (
          <span className="text-[11px] text-[#475569]">Pillars: {p.activePillarsLabel}</span>
        )}
      </div>
      {p.stories.length === 0 ? (
        <p className="text-[12px] text-[#475569]">
          No Story Bank cards yet — run the Text Life Interview in Vault to extract concrete lived
          stories that auto-fill these starters.
        </p>
      ) : (
        <ul className="max-h-[160px] space-y-1.5 overflow-y-auto">
          {p.stories.slice(0, 6).map((story) => (
            <StorySuggestionButton
              key={story.id}
              onPick={p.onPickStory}
              selected={p.attachedStoryId === story.id}
              story={story}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export interface StarterMadLibsPaneProps {
  readonly starter: PostStarter;
  readonly blanks: readonly string[];
  readonly filledLine: string;
  readonly stories: readonly StoryDto[];
  readonly attachedStory: StoryDto | null;
  readonly activePillarsLabel: string;
  readonly onChangeBlank: (idx: number, val: string) => void;
  readonly onPickStory: (story: StoryDto) => void;
  readonly onLaunch: () => void;
}

export function StarterMadLibsPane(p: StarterMadLibsPaneProps) {
  const blankIndices = useMemo(
    () => Array.from({ length: p.starter.blankCount }, (_, idx) => idx),
    [p.starter.blankCount],
  );
  return (
    <div className="space-y-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Starter #{String(p.starter.number)} · {p.starter.categoryLabel}
        </p>
        <p className="mt-1 text-[15px] font-bold text-[#0f172a]">{p.filledLine}</p>
      </div>
      {blankIndices.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {blankIndices.map((idx) => (
            <StarterBlankInput
              key={`${p.starter.id}-${String(idx)}`}
              index={idx}
              onChange={p.onChangeBlank}
              value={p.blanks[idx] ?? ""}
            />
          ))}
        </div>
      ) : null}
      <StorySuggestionsList
        activePillarsLabel={p.activePillarsLabel}
        attachedStoryId={p.attachedStory?.id ?? null}
        onPickStory={p.onPickStory}
        stories={p.stories}
      />
      <div className="flex justify-end border-t border-[#cbd5e1] pt-3">
        <Button className={BTN_PRIMARY} onClick={p.onLaunch}>
          <span>Send Starter to Composer</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
