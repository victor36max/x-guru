import { CANDIDATE_SHAPES, type StallTopicTest } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useRef, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";
import type { StallDiagnosisResponseDto } from "../../lib";

export interface KeyedStallTopicTest extends StallTopicTest {
  readonly id: string;
}

export const SHAPE_OPTIONS = CANDIDATE_SHAPES.map((s) => ({ value: s.id, label: s.label }));

export function useStallNumericFields() {
  const [lockedShape, setLockedShape] = useState("list");
  const [daysStalled, setDaysStalled] = useState("10");
  const [prevImp, setPrevImp] = useState("200000");
  const [prevFol, setPrevFol] = useState("260");
  const [currImp, setCurrImp] = useState("200000");
  const [currFol, setCurrFol] = useState("110");
  const [viewsStalled, setViewsStalled] = useState(true);
  const [topicTests, setTopicTests] = useState<readonly KeyedStallTopicTest[]>([]);
  const nextTestIdRef = useRef(1);
  const onShapeChange = useCallback((next: string | null) => {
    if (next !== null) setLockedShape(next);
  }, []);
  const onViewsStalledToggle = useCallback((c: CheckedState) => {
    setViewsStalled(c === true);
  }, []);
  const onAddTest = useCallback((t: StallTopicTest) => {
    const id = `stall-test-${String(nextTestIdRef.current++)}`;
    setTopicTests((p) => [...p, { ...t, id }]);
  }, []);
  const onRemoveTest = useCallback((id: string) => {
    setTopicTests((p) => p.filter((item) => item.id !== id));
  }, []);
  return {
    lockedShape,
    onShapeChange,
    daysStalled,
    setDaysStalled,
    prevImp,
    setPrevImp,
    prevFol,
    setPrevFol,
    currImp,
    setCurrImp,
    currFol,
    setCurrFol,
    viewsStalled,
    onViewsStalledToggle,
    topicTests,
    onAddTest,
    onRemoveTest,
  };
}

function StallStatGrid({ result }: { readonly result: StallDiagnosisResponseDto }) {
  return (
    <div className="grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-3">
      <div className="rounded-[4px] border border-[#24345e] bg-[#111b3e] p-2.5">
        <p className="text-[#94a3b8]">Follows / 1M</p>
        <p className="tnum font-bold text-white">
          {String(Math.round(result.previousFollowsPer1M))} -&gt;{" "}
          {String(Math.round(result.currentFollowsPer1M))}
        </p>
      </div>
      <div className="rounded-[4px] border border-[#24345e] bg-[#111b3e] p-2.5">
        <p className="text-[#94a3b8]">Failed Topic Tests</p>
        <p className="tnum font-bold text-white">{String(result.failedTopicTestsCount)} / 3</p>
      </div>
      <div className="rounded-[4px] border border-[#24345e] bg-[#111b3e] p-2.5">
        <p className="text-[#94a3b8]">Wait Remaining</p>
        <p className="tnum font-bold text-white">{String(result.waitDaysRemaining)}d</p>
      </div>
    </div>
  );
}

export function StallResultBox({ result }: { readonly result: StallDiagnosisResponseDto }) {
  const badgeTone =
    result.state === "change_shape"
      ? "border-[#ffc20e] text-[#fde07a]"
      : result.state === "healthy" || result.state === "recovered_topic_refresh"
        ? "border-[#22b14c] text-[#7ede99]"
        : "border-[#1e5bff] text-[#93c5fd]";
  return (
    <div
      className="space-y-3 rounded-[6px] border border-[#24345e] bg-[#080e24] p-4 text-[#f8fafc]"
      data-testid="stall-diagnosis-result"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-bold text-white">
          State: {result.state.replaceAll("_", " ").toUpperCase()}
        </p>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}>
          {result.canChangeShape ? "Shape Change Unlocked" : `Shape "${result.lockedShape}" Locked`}
        </span>
      </div>
      <p className="text-[13px] text-[#dbe4f5]">{result.nextAction}</p>
      <StallStatGrid result={result} />
      {result.isFollowsPer1MDecaying ? (
        <div
          className="rounded-[4px] border border-[#e21d2d] bg-[#111b3e] px-3 py-2 text-[12px] font-semibold text-[#fcc2c7]"
          data-testid="follows-decay-alert"
          role="alert"
        >
          Follows-per-1M Impressions Decay Alert: dropped{" "}
          {String(Math.round(result.followsPer1MDecayRate * 100))}% (&gt;30%). Change topic first.
        </div>
      ) : null}
    </div>
  );
}

function TopicTestEntryRow({
  test,
  order,
  onRemove,
}: {
  readonly test: KeyedStallTopicTest;
  readonly order: number;
  readonly onRemove: (id: string) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(test.id);
  }, [onRemove, test.id]);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px]">
      <span className="font-semibold text-[#0f172a]">
        Test #{String(order)}: {test.topic} ({String(test.postCount)}p · median{" "}
        {String(test.medianViews)} · {test.succeeded ? "Worked" : "Died"})
      </span>
      <Button
        aria-label={`Remove topic test ${test.topic}`}
        className={BTN_PORCELAIN_SECONDARY}
        onClick={handleRemove}
      >
        Remove
      </Button>
    </li>
  );
}

function TopicTestInputsRow({
  name,
  setName,
  median,
  setMedian,
  succeeded,
  onToggle,
  handleAdd,
}: {
  readonly name: string;
  readonly setName: (v: string) => void;
  readonly median: string;
  readonly setMedian: (v: string) => void;
  readonly succeeded: boolean;
  readonly onToggle: (c: CheckedState) => void;
  readonly handleAdd: () => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1.2fr)_140px_auto_auto] md:items-end">
      <Field className="space-y-1" name="stallNewTopic">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Fresh Topic Tested</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={setName}
          placeholder="e.g. Solo founder pricing"
          value={name}
        />
      </Field>
      <Field className="space-y-1" name="stallTopicMedian">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Median Views</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={setMedian}
          type="number"
          value={median}
        />
      </Field>
      <CheckboxField checked={succeeded} label="Topic worked" onCheckedChange={onToggle} />
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleAdd}>
        Add Topic Test
      </Button>
    </div>
  );
}

function TopicTestList({
  tests,
  onRemove,
}: {
  readonly tests: readonly KeyedStallTopicTest[];
  readonly onRemove: (id: string) => void;
}) {
  if (tests.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {tests.map((t, idx) => (
        <TopicTestEntryRow key={t.id} onRemove={onRemove} order={idx + 1} test={t} />
      ))}
    </ul>
  );
}

export function StallTopicTestAdder({
  topicTests,
  onAdd,
  onRemove,
}: {
  readonly topicTests: readonly KeyedStallTopicTest[];
  readonly onAdd: (test: StallTopicTest) => void;
  readonly onRemove: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [median, setMedian] = useState("120");
  const [succeeded, setSucceeded] = useState(false);
  const onToggle = useCallback((c: CheckedState) => {
    setSucceeded(c === true);
  }, []);
  const handleAdd = useCallback(() => {
    if (name.trim().length === 0) return;
    onAdd({
      topic: name.trim(),
      postCount: 3,
      medianViews: Math.max(0, Number(median) || 0),
      succeeded,
    });
    setName("");
  }, [median, name, onAdd, succeeded]);

  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-3.5">
      <p className="text-[12px] font-bold text-[#0f172a]">
        Fresh Topic Tests Under Locked Shape ({String(topicTests.length)} / 3 logged)
      </p>
      <TopicTestInputsRow
        handleAdd={handleAdd}
        median={median}
        name={name}
        onToggle={onToggle}
        setMedian={setMedian}
        setName={setName}
        succeeded={succeeded}
      />
      <TopicTestList onRemove={onRemove} tests={topicTests} />
    </div>
  );
}
