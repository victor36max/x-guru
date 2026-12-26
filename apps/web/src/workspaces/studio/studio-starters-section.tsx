import {
  POST_STARTERS,
  type PostStarter,
  type PostStarterCategory,
  fillPostStarter,
  getPostStarterById,
  getStarterTestingProgress,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { PORCELAIN_CARD } from "../../components/ui";
import type { StoryDto, TopicPillarDto } from "../../lib";
import { StarterMadLibsPane } from "./studio-starters-pane";

type CategoryFilter = "all" | PostStarterCategory;

const CATEGORY_TABS: readonly { readonly id: CategoryFilter; readonly label: string }[] = [
  { id: "all", label: "All (40)" },
  { id: "from_your_life", label: "From your life" },
  { id: "from_your_work", label: "From your work" },
  { id: "about_them", label: "About them" },
  { id: "to_start_an_argument", label: "To start an argument" },
];

const FALLBACK_STARTER: PostStarter = {
  id: "life-01",
  number: 1,
  category: "from_your_life",
  categoryLabel: "From your life",
  text: "The most expensive thing I ever learned for free:",
  blankCount: 0,
};

interface CategoryFilterButtonProps {
  readonly id: CategoryFilter;
  readonly label: string;
  readonly active: boolean;
  readonly onSelect: (id: CategoryFilter) => void;
}

function CategoryFilterButton({ id, label, active, onSelect }: CategoryFilterButtonProps) {
  const handleClick = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);
  return (
    <Button
      aria-pressed={active}
      className={
        active
          ? "rounded-[4px] border border-[#1e5bff] bg-[#1e5bff] px-3 py-1.5 text-[12px] font-bold text-white"
          : "rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0f172a] hover:border-[#1e5bff]"
      }
      onClick={handleClick}
    >
      {label}
    </Button>
  );
}

interface StarterRowButtonProps {
  readonly starter: PostStarter;
  readonly selected: boolean;
  readonly tested: boolean;
  readonly onSelect: (starter: PostStarter) => void;
}

function StarterRowButton({ starter, selected, tested, onSelect }: StarterRowButtonProps) {
  const handleClick = useCallback(() => {
    onSelect(starter);
  }, [onSelect, starter]);
  return (
    <li>
      <Button
        aria-pressed={selected}
        className={
          selected
            ? "flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#1e5bff] bg-[#eff4ff] px-3 py-2 text-left text-[13px] font-semibold text-[#0f172a]"
            : "flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-left text-[13px] text-[#0f172a] hover:border-[#1e5bff]"
        }
        onClick={handleClick}
      >
        <span className="min-w-0 flex-1">
          <span className="tnum mr-2 text-[11px] font-bold text-[#475569]">
            #{String(starter.number)}
          </span>
          {starter.text}
        </span>
        {tested ? (
          <span className="shrink-0 rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[10px] font-bold text-[#125c28]">
            Tested
          </span>
        ) : null}
      </Button>
    </li>
  );
}

interface StartersCatalogProps {
  readonly category: CategoryFilter;
  readonly visibleStarters: readonly PostStarter[];
  readonly selectedId: string;
  readonly testedSet: ReadonlySet<string>;
  readonly onSelectCategory: (c: CategoryFilter) => void;
  readonly onSelectStarter: (s: PostStarter) => void;
}

function StartersCatalogColumn(p: StartersCatalogProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((tab) => (
          <CategoryFilterButton
            key={tab.id}
            active={p.category === tab.id}
            id={tab.id}
            label={tab.label}
            onSelect={p.onSelectCategory}
          />
        ))}
      </div>
      <ul className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
        {p.visibleStarters.map((starter) => (
          <StarterRowButton
            key={starter.id}
            onSelect={p.onSelectStarter}
            selected={p.selectedId === starter.id}
            starter={starter}
            tested={p.testedSet.has(starter.id)}
          />
        ))}
      </ul>
    </div>
  );
}

function useStartersSelection(catalog: readonly PostStarter[]) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [selectedStarter, setSelectedStarter] = useState<PostStarter>(
    () => catalog[0] ?? POST_STARTERS[0] ?? FALLBACK_STARTER,
  );
  const [blanks, setBlanks] = useState<readonly string[]>(["", "", ""]);
  const [attachedStory, setAttachedStory] = useState<StoryDto | null>(null);

  const visibleStarters = useMemo(
    () => (category === "all" ? catalog : catalog.filter((item) => item.category === category)),
    [catalog, category],
  );
  const filledLine = useMemo(() => {
    if (getPostStarterById(selectedStarter.id) !== null) {
      return fillPostStarter(selectedStarter.id, blanks.slice(0, selectedStarter.blankCount));
    }
    let idx = 0;
    return selectedStarter.text.replaceAll("___", () => {
      const next = blanks[idx]?.trim() ?? "";
      idx += 1;
      return next.length > 0 ? next : "___";
    });
  }, [blanks, selectedStarter.blankCount, selectedStarter.id, selectedStarter.text]);
  const onSelectStarter = useCallback((starter: PostStarter) => {
    setSelectedStarter(starter);
    setBlanks(["", "", ""]);
  }, []);
  const onChangeBlank = useCallback((idx: number, val: string) => {
    setBlanks((prev) => prev.map((item, i) => (i === idx ? val : item)));
  }, []);
  const onPickStory = useCallback((story: StoryDto) => {
    setAttachedStory((prev) => (prev?.id === story.id ? null : story));
    setBlanks((prev) =>
      (prev[0] ?? "").trim().length === 0 ? [story.title, prev[1] ?? "", prev[2] ?? ""] : prev,
    );
  }, []);

  return {
    category,
    setCategory,
    selectedStarter,
    blanks,
    attachedStory,
    visibleStarters,
    filledLine,
    onSelectStarter,
    onChangeBlank,
    onPickStory,
  };
}

export interface StudioStartersSectionProps {
  readonly starters: readonly PostStarter[];
  readonly stories: readonly StoryDto[];
  readonly topics: readonly TopicPillarDto[];
  readonly testedStarterIds: readonly string[];
  readonly onLaunchStarter: (payload: {
    readonly starterId: string;
    readonly filledLine: string;
    readonly storyId: string | null;
    readonly storyContext: string | null;
  }) => void;
}

function StartersHeader({
  calibrationNote,
  testedCount,
  total,
}: {
  readonly calibrationNote: string;
  readonly testedCount: number;
  readonly total: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          40-Starter Mad-Libs Launcher (Ch 21)
        </h2>
        <p className="mt-0.5 text-[12px] text-[#475569]">{calibrationNote}</p>
      </div>
      <span
        className="tnum rounded-full border border-[#1e5bff] bg-[#eff4ff] px-3 py-1 text-[12px] font-bold text-[#1548cc]"
        data-testid="starters-progress-badge"
      >
        {String(testedCount)} / {String(total)} tested
      </span>
    </div>
  );
}

function formatStoryContext(story: StoryDto | null): string | null {
  return story === null ? null : `${story.sharpDetail}\n${story.onlyIKnowFact}`;
}

function formatActivePillars(topics: readonly TopicPillarDto[]): string {
  return topics
    .filter((t) => t.isActive)
    .map((t) => t.label)
    .join(" · ");
}

export function StudioStartersSection(p: StudioStartersSectionProps) {
  const s = useStartersSelection(p.starters.length > 0 ? p.starters : POST_STARTERS);
  const testedSet = useMemo(() => new Set(p.testedStarterIds), [p.testedStarterIds]);
  const progress = useMemo(
    () => getStarterTestingProgress(p.testedStarterIds),
    [p.testedStarterIds],
  );
  const handleLaunch = useCallback(() => {
    p.onLaunchStarter({
      starterId: s.selectedStarter.id,
      filledLine: s.filledLine,
      storyId: s.attachedStory?.id ?? null,
      storyContext: formatStoryContext(s.attachedStory),
    });
  }, [p, s.attachedStory, s.filledLine, s.selectedStarter.id]);

  return (
    <section className={PORCELAIN_CARD} data-testid="starters-launcher">
      <StartersHeader
        calibrationNote={progress.calibrationNote}
        testedCount={progress.testedCount}
        total={progress.total}
      />
      <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <StartersCatalogColumn
          category={s.category}
          onSelectCategory={s.setCategory}
          onSelectStarter={s.onSelectStarter}
          selectedId={s.selectedStarter.id}
          testedSet={testedSet}
          visibleStarters={s.visibleStarters}
        />
        <StarterMadLibsPane
          activePillarsLabel={formatActivePillars(p.topics)}
          attachedStory={s.attachedStory}
          blanks={s.blanks}
          filledLine={s.filledLine}
          onChangeBlank={s.onChangeBlank}
          onLaunch={handleLaunch}
          onPickStory={s.onPickStory}
          starter={s.selectedStarter}
          stories={p.stories}
        />
      </div>
    </section>
  );
}
