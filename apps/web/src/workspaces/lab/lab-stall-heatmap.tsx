import { useMemo } from "react";
import { ENAMEL_CARD } from "../../components/ui";
import { type MatrixResponseDto, buildMatrixCellLookup, makeMatrixCellKey } from "../../lib";

function heatCellClass(medianViews: number, tested: boolean): string {
  if (!tested) return "border-[#24345e] bg-[#080e24] text-[#64748b]";
  if (medianViews >= 10_000) return "border-[#22b14c] bg-[#125c28] text-white";
  if (medianViews >= 1_500) return "border-[#1e5bff] bg-[#1548cc] text-white";
  return "border-[#36497a] bg-[#1d2b57] text-[#dbe4f5]";
}

function HeatmapTable({ matrixData }: { readonly matrixData: MatrixResponseDto }) {
  const cellLookup = useMemo(
    () => buildMatrixCellLookup(matrixData.matrix.cells),
    [matrixData.matrix.cells],
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] border-separate border-spacing-1 text-left text-[11px]">
        <thead>
          <tr className="text-[#94a3b8]">
            <th className="px-2 py-1 font-semibold">Topic \ Shape</th>
            {matrixData.shapes.map((shape) => (
              <th key={shape.id} className="px-1.5 py-1 font-semibold">
                {shape.label.replace(/^A\s+/u, "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrixData.topics.map((topic) => (
            <tr key={topic}>
              <td className="px-2 py-1.5 font-bold text-[#f8fafc]">{topic}</td>
              {matrixData.shapes.map((shape) => {
                const cell = cellLookup.get(makeMatrixCellKey(topic, shape.id));
                const tested = cell !== undefined && cell.postCount > 0;
                return (
                  <td
                    key={`${topic}-${shape.id}`}
                    className={`tnum rounded-[4px] border px-2 py-1.5 text-center font-semibold ${heatCellClass(cell?.medianViews ?? 0, tested)}`}
                  >
                    {tested ? String(Math.round(cell.medianViews)) : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FormatTopicHeatmap({
  matrixData,
}: {
  readonly matrixData: MatrixResponseDto | undefined;
}) {
  return (
    <section className={`${ENAMEL_CARD} space-y-3 p-5`}>
      <div>
        <h2 className="text-[15px] font-bold text-white">Format × Topic Heatmap (Ch 13)</h2>
        <p className="mt-0.5 text-[12px] text-[#94a3b8]">
          Cell intensity tracks median views per shape × locked topic.
        </p>
      </div>
      {matrixData === undefined || matrixData.topics.length === 0 ? (
        <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-4 text-[12px] text-[#94a3b8]">
          Lock your 3 Topic Pillars in Vault to populate the Format × Topic heatmap.
        </p>
      ) : (
        <HeatmapTable matrixData={matrixData} />
      )}
    </section>
  );
}
