import { ENAMEL_CARD } from "../../components/ui";
import type { ExperimentDto } from "../../lib";

export function ExperimentHistoryCard({ history }: { readonly history: readonly ExperimentDto[] }) {
  const past = history.filter((item) => item.status !== "active");
  if (past.length === 0) return null;
  return (
    <section className={`${ENAMEL_CARD} space-y-3 p-5`} data-testid="experiment-history-list">
      <h3 className="text-[14px] font-bold text-white">
        Past 10-Post Repair Experiments ({String(past.length)})
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#24345e] text-[#94a3b8]">
              <th className="py-1.5 pr-3 font-semibold">Repair Row</th>
              <th className="py-1.5 pr-3 font-semibold">Variable Changed</th>
              <th className="py-1.5 pr-3 font-semibold">Posts</th>
              <th className="py-1.5 pr-3 font-semibold">Before → After Median</th>
              <th className="py-1.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24345e]">
            {past.slice(0, 6).map((item) => (
              <tr key={item.id} data-agent-item={`experiment:${item.id}`}>
                <td className="py-2 pr-3 font-semibold text-white">
                  {item.repairRowKey.replaceAll("_", " ")}
                </td>
                <td className="py-2 pr-3 text-[#dbe4f5]">{item.variableChanged}</td>
                <td className="tnum py-2 pr-3 text-[#dbe4f5]">
                  {String(item.postsCounted)} / {String(item.targetPosts)}
                </td>
                <td className="tnum py-2 pr-3 font-semibold text-[#7ede99]">
                  {item.beforeMedian === null ? "—" : String(Math.round(item.beforeMedian))} →{" "}
                  {item.afterMedian === null ? "—" : String(Math.round(item.afterMedian))}
                </td>
                <td className="py-2 font-bold text-[#93c5fd] uppercase">{item.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
