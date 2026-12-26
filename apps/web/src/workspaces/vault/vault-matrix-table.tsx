import { DAY_46_PATIENCE_ANCHOR, FORMAT_DISCOVERY_SPRINT_DAYS } from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useMemo } from "react";
import {
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_INPUT,
  ProgressBarField,
} from "../../components/ui";
import { type MatrixResponseDto, buildMatrixCellLookup, makeMatrixCellKey } from "../../lib";

function MatrixCellContent({
  cell,
}: {
  readonly cell: MatrixResponseDto["matrix"]["cells"][number] | undefined;
}) {
  if (cell === undefined || !cell.tested) {
    return (
      <span className="inline-block rounded-[4px] border border-dashed border-[#cbd5e1] px-2 py-1 text-[11px] text-[#64748b]">
        Untested
      </span>
    );
  }
  return (
    <div className="rounded-[4px] border border-[#1e5bff]/40 bg-[#eff4ff] px-2.5 py-1.5">
      <p className="tnum font-bold text-[#0f172a]">
        {String(cell.postCount)} post{cell.postCount === 1 ? "" : "s"}
      </p>
      <p className="tnum text-[11px] text-[#1548cc]">
        Median {String(Math.round(cell.medianViews))} · Best {String(cell.bestViews)}
      </p>
    </div>
  );
}

function MatrixShapeRow({
  shape,
  topics,
  isWinner,
  cellLookup,
}: {
  readonly shape: MatrixResponseDto["shapes"][number];
  readonly topics: readonly string[];
  readonly isWinner: boolean;
  readonly cellLookup: ReadonlyMap<string, MatrixResponseDto["matrix"]["cells"][number]>;
}) {
  return (
    <tr className={isWinner ? "bg-[#ecfdf1]" : "bg-white"}>
      <td className="px-3 py-2.5 align-top">
        <p className="font-bold text-[#0f172a]">
          {shape.label}
          {isWinner ? (
            <span className="ml-2 rounded-full border border-[#22b14c] bg-white px-2 py-0.5 text-[10px] font-bold text-[#125c28]">
              WINNER
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 text-[11px] text-[#475569]">{shape.promptHint}</p>
      </td>
      {topics.map((topic) => (
        <td key={`${topic}-${shape.id}`} className="px-3 py-2.5 align-top">
          <MatrixCellContent cell={cellLookup.get(makeMatrixCellKey(topic, shape.id))} />
        </td>
      ))}
    </tr>
  );
}

export function MatrixGridTable({ data }: { readonly data: MatrixResponseDto }) {
  const cellLookup = useMemo(() => buildMatrixCellLookup(data.matrix.cells), [data.matrix.cells]);
  if (data.topics.length === 0) {
    return (
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-5 text-[13px] text-[#475569]">
        <p className="font-bold text-[#0f172a]">Lock your 3 Topic Pillars first</p>
        <p className="mt-1">
          Open &ldquo;3-Topic Lock &amp; Profile&rdquo; to save 1–3 topic pillars.
        </p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-[6px] border border-[#cbd5e1] bg-white">
      <table className="w-full min-w-[680px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[#cbd5e1] bg-[#f1f5f9] text-[#0f172a]">
            <th className="px-3 py-2.5 font-bold">Shape (10 Candidates)</th>
            {data.topics.map((topic) => (
              <th key={topic} className="px-3 py-2.5 font-bold">
                {topic}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">
          {data.shapes.map((shape) => (
            <MatrixShapeRow
              key={shape.id}
              cellLookup={cellLookup}
              isWinner={data.winner.winningShape === shape.id}
              shape={shape}
              topics={data.topics}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PatienceAnchorBox({
  daysTesting,
  daysTestingInput,
  onDaysChange,
}: {
  readonly daysTesting: number;
  readonly daysTestingInput: string;
  readonly onDaysChange: (v: string) => void;
}) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <h3 className="text-[14px] font-bold text-[#0f172a]">
        Day {String(DAY_46_PATIENCE_ANCHOR)} Patience Anchor (Ch 10)
      </h3>
      <p className="mt-1 text-[12px] text-[#475569]">
        Run the {String(FORMAT_DISCOVERY_SPRINT_DAYS)}-day test calmly. Breakthrough format arrived
        Day {String(DAY_46_PATIENCE_ANCHOR)}.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field className="w-36 space-y-1" name="daysTestingInput">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Days Testing</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            min={0}
            onValueChange={onDaysChange}
            type="number"
            value={daysTestingInput}
          />
        </Field>
        <div className="min-w-[180px] flex-1 pb-1">
          <ProgressBarField
            label="Patience Anchor Progress"
            max={DAY_46_PATIENCE_ANCHOR}
            tone={daysTesting >= DAY_46_PATIENCE_ANCHOR ? "green" : "cobalt"}
            value={daysTesting}
            valueText={`Day ${String(daysTesting)} / ${String(DAY_46_PATIENCE_ANCHOR)}`}
          />
        </div>
      </div>
    </div>
  );
}

export function CoverageSummaryBox({ data }: { readonly data: MatrixResponseDto }) {
  const coveragePct = Math.round(data.matrix.coverageRate * 100);
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <h3 className="text-[14px] font-bold text-[#0f172a]">
        3×10 Matrix Coverage ({String(coveragePct)}%)
      </h3>
      <div className="mt-3">
        <ProgressBarField
          label="Tested Topic × Shape Cells"
          max={Math.max(1, data.matrix.totalCellsCount)}
          tone={coveragePct >= 50 ? "green" : "cobalt"}
          value={data.matrix.testedCellsCount}
          valueText={`${String(data.matrix.testedCellsCount)} / ${String(data.matrix.totalCellsCount)} cells`}
        />
      </div>
      <div className="mt-2">
        <FormStatusLine
          errorMessage={null}
          idleMessage={`${String(data.matrix.untestedCells.length)} untested combinations left.`}
          savedMessage={null}
        />
      </div>
    </div>
  );
}
