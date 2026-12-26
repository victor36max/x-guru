import { POST_KINDS, POST_SHAPES, type PostKind, type PostShape } from "@x-guru/core";
import { useCallback, useMemo } from "react";
import { SelectField, type SelectOption } from "../../components/ui";
import type { TopicPillarDto } from "../../lib";
import type { StudioDraftState } from "./studio-state";

const KIND_LABELS: Readonly<Record<PostKind, string>> = {
  original: "Original Post",
  quote: "Moving-Train Quote",
  v2: "V2 Same-Day Follow-up",
  self_quote: "Delayed Self-Quote",
  intro: "4-Line Intro",
  lets_connect: "Let's Connect",
};

const SHAPE_LABELS: Readonly<Record<PostShape, string>> = {
  list: "Bookmarkable List",
  two_answer_question: "Two-Answer Question",
  before_after: "Before & After",
  photo_one_line: "Photo + 1 Line",
  ranking: "Unfair Ranking",
  tiny_story_dialogue: "Tiny Story / Dialogue",
  table: "Compact Table",
  wrong_instruction: "Wrong Instruction",
  price_breakdown: "Price Breakdown",
  letter_to_someone: "Letter to Someone",
  quadrant_chart: "2x2 Quadrant Chart",
  other: "Other Shape",
};

const KIND_ITEMS: SelectOption<PostKind>[] = POST_KINDS.map((kind) => ({
  value: kind,
  label: KIND_LABELS[kind],
}));

const SHAPE_ITEMS: SelectOption[] = [
  { value: "__none__", label: "No shape selected" },
  ...POST_SHAPES.map((shape) => ({ value: shape, label: SHAPE_LABELS[shape] })),
];

const isPostKind = (v: string): v is PostKind => (POST_KINDS as readonly string[]).includes(v);
const isPostShape = (v: string): v is PostShape => (POST_SHAPES as readonly string[]).includes(v);

interface ComposerMetaRowProps {
  readonly draft: StudioDraftState;
  readonly topics: readonly TopicPillarDto[];
  readonly onPatchDraft: (patch: Partial<StudioDraftState>) => void;
}

function useMetaHandlers(onPatchDraft: (patch: Partial<StudioDraftState>) => void) {
  const onKindChange = useCallback(
    (next: string | null) => {
      if (next !== null && isPostKind(next)) {
        onPatchDraft({ kind: next });
      }
    },
    [onPatchDraft],
  );
  const onShapeChange = useCallback(
    (next: string | null) => {
      onPatchDraft({ shape: next !== null && isPostShape(next) ? next : null });
    },
    [onPatchDraft],
  );
  const onTopicChange = useCallback(
    (next: string | null) => {
      onPatchDraft({ topicPillarId: next === null || next === "__none__" ? null : next });
    },
    [onPatchDraft],
  );
  return { onKindChange, onShapeChange, onTopicChange };
}

export function ComposerMetaRow({ draft, topics, onPatchDraft }: ComposerMetaRowProps) {
  const topicItems = useMemo<SelectOption[]>(
    () => [
      { value: "__none__", label: "Untagged (3-Lock)" },
      ...topics
        .filter((t) => t.isActive)
        .map((t) => ({ value: t.id, label: `Pillar ${String(t.slot)}: ${t.label}` })),
    ],
    [topics],
  );
  const h = useMetaHandlers(onPatchDraft);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <SelectField
        items={KIND_ITEMS}
        label="Post Kind"
        onValueChange={h.onKindChange}
        value={draft.kind}
      />
      <SelectField
        items={SHAPE_ITEMS}
        label="Format Shape"
        onValueChange={h.onShapeChange}
        value={draft.shape ?? "__none__"}
      />
      <SelectField
        items={topicItems}
        label="Topic Pillar (3-Lock)"
        onValueChange={h.onTopicChange}
        value={draft.topicPillarId ?? "__none__"}
      />
    </div>
  );
}
