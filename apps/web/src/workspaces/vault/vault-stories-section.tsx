import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  ProgressBarField,
  SelectField,
} from "../../components/ui";
import type { StoryDto, TopicPillarDto } from "../../lib";
import { StoryCardItem } from "./vault-stories-card";
import { useStoryBankForm } from "./vault-stories-hooks";

function StoryCoreFields({ f }: { readonly f: ReturnType<typeof useStoryBankForm> }) {
  return (
    <>
      <Field className="space-y-1.5" name="storyTitle">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Story Title</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={f.setTitle}
          placeholder="e.g. Paid $4,200 for a landing page nobody read"
          required
          value={f.title}
        />
      </Field>
      <SelectField
        items={f.topicItems}
        label="Topic Pillar"
        onValueChange={f.onTopicChange}
        value={f.topicPillarId}
      />
      <Field className="space-y-1.5" name="storySharpDetail">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Concrete Lived Detail</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={f.setSharpDetail}
          placeholder="What happened, exact price/date/number?"
          required
          rows={2}
          value={f.sharpDetail}
        />
      </Field>
    </>
  );
}

function StoryDetailFields({ f }: { readonly f: ReturnType<typeof useStoryBankForm> }) {
  return (
    <>
      <Field className="space-y-1.5" name="storyOnlyIKnow">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Only-I-Know Fact (Ch 23 Check #4)</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={f.setOnlyIKnowFact}
          placeholder="One detail nobody else could fake or Google."
          required
          rows={2}
          value={f.onlyIKnowFact}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Powers the 5-Check Gate &amp; 40 Post Starters.
        </FieldDescription>
      </Field>
      <Field className="space-y-1.5" name="storyRawNote">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Raw / Bilingual Brain-Dump (optional)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={f.setRawNote}
          placeholder="Original rough note or non-English phrasing…"
          rows={2}
          value={f.rawNote}
        />
      </Field>
    </>
  );
}

function StoryEditorCard({ f }: { readonly f: ReturnType<typeof useStoryBankForm> }) {
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        {f.editingId === null ? "Add Personal Story Card" : "Edit Personal Story Card"}
      </h2>
      <p className="mt-1 text-[13px] text-[#475569]">
        Lived life beats generic opinions (1.15M vs 757 median).
      </p>
      <form className="mt-4 space-y-3.5" onSubmit={f.onSubmit}>
        <StoryCoreFields f={f} />
        <StoryDetailFields f={f} />
        <div className="flex flex-wrap items-center gap-2">
          <Button className={BTN_PRIMARY} disabled={f.isPending} type="submit">
            {f.isPending ? "Saving…" : f.editingId === null ? "Save Story Card" : "Update Story"}
          </Button>
          {f.editingId === null ? null : (
            <Button className={BTN_PORCELAIN_SECONDARY} onClick={f.resetForm}>
              Cancel Edit
            </Button>
          )}
        </div>
        <FormStatusLine
          errorMessage={f.errorMessage}
          idleMessage="Target 100 durable story cards across 90 days."
          savedMessage={f.savedMessage}
        />
      </form>
    </section>
  );
}

function StoryFiltersBar({
  totalCount,
  searchText,
  setSearchText,
  filterPillar,
  onFilterChange,
  filterItems,
}: {
  readonly totalCount: number;
  readonly searchText: string;
  readonly setSearchText: (v: string) => void;
  readonly filterPillar: string;
  readonly onFilterChange: (v: string | null) => void;
  readonly filterItems: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-3 border-b border-[#cbd5e1] pb-4">
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        Personal Story Bank ({String(totalCount)})
      </h2>
      <ProgressBarField
        label="90-Day Story Runway (Ch 24)"
        max={100}
        tone={totalCount >= 100 ? "green" : "cobalt"}
        value={totalCount}
        valueText={`${String(totalCount)} / 100 stories`}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field className="space-y-1" name="storySearch">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Search Stories</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={setSearchText}
            placeholder="Filter by title or detail…"
            value={searchText}
          />
        </Field>
        <SelectField
          items={filterItems}
          label="Filter by Pillar"
          onValueChange={onFilterChange}
          value={filterPillar}
        />
      </div>
    </div>
  );
}

function StoryBankList({
  filtered,
  pillarLookup,
  f,
}: {
  readonly filtered: readonly StoryDto[];
  readonly pillarLookup: ReadonlyMap<string, string>;
  readonly f: ReturnType<typeof useStoryBankForm>;
}) {
  if (filtered.length === 0) {
    return (
      <p className="mt-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
        No matching story cards yet.
      </p>
    );
  }
  return (
    <ul className="mt-4 space-y-2.5" data-testid="story-bank-list">
      {filtered.map((story) => (
        <StoryCardItem
          key={story.id}
          isDeleting={f.isDeleting}
          onDelete={f.onDelete}
          onEdit={f.startEditing}
          pillarLabel={
            story.topicPillarId === null || story.topicPillarId === undefined
              ? null
              : (pillarLookup.get(story.topicPillarId) ?? null)
          }
          story={story}
        />
      ))}
    </ul>
  );
}

export function VaultStoriesSection({
  stories,
  topics,
}: {
  readonly stories: readonly StoryDto[];
  readonly topics: readonly TopicPillarDto[];
}) {
  const [filterPillar, setFilterPillar] = useState("all");
  const [searchText, setSearchText] = useState("");
  const f = useStoryBankForm(topics);
  const filterItems = useMemo(
    () => [
      { value: "all", label: "All pillars" },
      ...topics.map((t) => ({ value: t.id, label: t.label })),
    ],
    [topics],
  );
  const pillarLookup = useMemo(() => new Map(topics.map((t) => [t.id, t.label])), [topics]);
  const onFilterChange = useCallback((next: string | null) => {
    if (next !== null) setFilterPillar(next);
  }, []);
  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return stories.filter(
      (s) =>
        (filterPillar === "all" || s.topicPillarId === filterPillar) &&
        (q.length === 0 ||
          s.title.toLowerCase().includes(q) ||
          s.sharpDetail.toLowerCase().includes(q) ||
          s.onlyIKnowFact.toLowerCase().includes(q)),
    );
  }, [filterPillar, searchText, stories]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
      <StoryEditorCard f={f} />
      <section className={`${PORCELAIN_CARD} p-5`}>
        <StoryFiltersBar
          filterItems={filterItems}
          filterPillar={filterPillar}
          onFilterChange={onFilterChange}
          searchText={searchText}
          setSearchText={setSearchText}
          totalCount={stories.length}
        />
        <StoryBankList f={f} filtered={filtered} pillarLookup={pillarLookup} />
      </section>
    </div>
  );
}
