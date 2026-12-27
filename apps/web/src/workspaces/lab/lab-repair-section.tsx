import type { ExperimentRepairKey, RepairTableRow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../components/ui";
import type { ExperimentDto, ExperimentsResponseDto, VaultLabPostDto } from "../../lib";
import { ActiveExperimentPanel } from "./lab-active-experiment";
import { useRepairExperimentForm } from "./lab-repair-hooks";

function RepairTableRowItem(p: {
  readonly row: RepairTableRow;
  readonly matched: boolean;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onPick: (row: RepairTableRow) => void;
}) {
  const { onPick, row } = p;
  const handlePick = useCallback(() => {
    onPick(row);
  }, [onPick, row]);
  return (
    <tr
      className={p.selected ? "bg-[#eff4ff]" : p.matched ? "bg-[#fffbeb]" : "bg-white"}
      data-agent-item={`repair_row:${p.row.key}`}
    >
      <td className="px-3 py-2.5 font-bold text-[#0f172a]">
        {p.row.symptom}
        {p.matched ? (
          <span className="ml-2 rounded-full border border-[#ffc20e] bg-white px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
            MATCH
          </span>
        ) : null}
      </td>
      <td className="px-3 py-2.5 text-[#475569]">{p.row.probableCause}</td>
      <td className="px-3 py-2.5 font-medium text-[#0f172a]">{p.row.whatToChange}</td>
      <td className="px-3 py-2.5 text-right">
        <Button
          aria-label={`Select repair row ${p.row.symptom}`}
          className={BTN_PORCELAIN_SECONDARY}
          disabled={p.disabled}
          onClick={handlePick}
        >
          {p.selected ? "Selected" : "Test (10 Posts)"}
        </Button>
      </td>
    </tr>
  );
}

function StartExperimentForm({ f }: { readonly f: ReturnType<typeof useRepairExperimentForm> }) {
  return (
    <form
      className="grid grid-cols-1 gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4 md:grid-cols-2"
      onSubmit={f.onStartSubmit}
    >
      <Field className="space-y-1" name="expVariable">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Single Variable Changed</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={f.setVariableChanged}
          required
          value={f.variableChanged}
        />
      </Field>
      <Field className="space-y-1" name="expHypothesis">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>10-Post Hypothesis</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={f.setHypothesis}
          required
          value={f.hypothesis}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
        <FormStatusLine
          errorMessage={f.errorMsg}
          idleMessage={`Selected row: ${f.selectedRowKey.replaceAll("_", " ")}`}
          savedMessage={f.statusMsg}
        />
        <Button className={BTN_PRIMARY} disabled={f.isStarting} type="submit">
          {f.isStarting ? "Locking…" : "Start 10-Post Experiment"}
        </Button>
      </div>
    </form>
  );
}

function RepairDiagInputs({ f }: { readonly f: ReturnType<typeof useRepairExperimentForm> }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="w-32 space-y-1" name="repairDiagMedian">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current Median</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setDiagMedian}
          type="number"
          value={f.diagMedian}
        />
      </Field>
      <Field className="w-32 space-y-1" name="repairDiagPrevMedian">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Prior Median</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setPrevMedian}
          placeholder="Optional"
          type="number"
          value={f.prevMedian}
        />
      </Field>
      <Field className="w-36 space-y-1" name="repairDiagUniqueRepliers">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Unique Repliers (10p)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setUniqueRepliers}
          placeholder="Optional"
          type="number"
          value={f.uniqueRepliers}
        />
      </Field>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={f.isDiagnosing}
        onClick={f.onRunAutoDiagnose}
      >
        {f.isDiagnosing ? "Diagnosing…" : "Auto-Diagnose Symptom"}
      </Button>
    </div>
  );
}

function RepairHeaderBar({ f }: { readonly f: ReturnType<typeof useRepairExperimentForm> }) {
  return (
    <div className="space-y-3 border-b border-[#cbd5e1] pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-[68ch]">
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Ch 22 Interactive 8-Row Repair Table &amp; 10-Post Experiment Lock
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Pick one repair row and lock that single variable for 10 posts.
          </p>
        </div>
        <RepairDiagInputs f={f} />
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <CheckboxField
          checked={f.oneHitFlag}
          label="One big hit without a repeatable format"
          onCheckedChange={f.onOneHitToggle}
        />
        <CheckboxField
          checked={f.hatesApp}
          label="Dreading opening the app lately"
          onCheckedChange={f.onHatesAppToggle}
        />
      </div>
    </div>
  );
}

function RepairTableGrid({
  rows,
  hasActive,
  matchedKeys,
  selectedRowKey,
  onPick,
}: {
  readonly rows: readonly RepairTableRow[];
  readonly hasActive: boolean;
  readonly matchedKeys: ReadonlySet<ExperimentRepairKey>;
  readonly selectedRowKey: ExperimentRepairKey;
  readonly onPick: (row: RepairTableRow) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-[6px] border border-[#cbd5e1] bg-white">
      <table className="w-full min-w-[680px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[#cbd5e1] bg-[#f1f5f9] text-[#0f172a]">
            <th className="px-3 py-2 font-bold">Symptom</th>
            <th className="px-3 py-2 font-bold">Probable Cause</th>
            <th className="px-3 py-2 font-bold">What to Change</th>
            <th className="px-3 py-2 text-right font-bold">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">
          {rows.map((row) => (
            <RepairTableRowItem
              key={row.key}
              disabled={hasActive}
              matched={matchedKeys.has(row.key)}
              onPick={onPick}
              row={row}
              selected={selectedRowKey === row.key}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExperimentHistoryCard({ history }: { readonly history: readonly ExperimentDto[] }) {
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

export function LabRepairSection({
  rows,
  experimentsData,
  baselineMedianViews,
  posts,
}: {
  readonly rows: readonly RepairTableRow[];
  readonly experimentsData: ExperimentsResponseDto;
  readonly baselineMedianViews: number;
  readonly posts: readonly VaultLabPostDto[];
}) {
  const f = useRepairExperimentForm(baselineMedianViews, posts);
  const matchedKeys = useMemo(
    () => new Set(f.diagnosis?.matchedRows.map((r) => r.key) ?? []),
    [f.diagnosis],
  );
  const hasActive = experimentsData.active !== null;
  return (
    <div className="space-y-5">
      {experimentsData.active === null ? null : (
        <ActiveExperimentPanel experiment={experimentsData.active} />
      )}
      <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
        <RepairHeaderBar f={f} />
        <RepairTableGrid
          hasActive={hasActive}
          matchedKeys={matchedKeys}
          onPick={f.onPickRow}
          rows={rows}
          selectedRowKey={f.selectedRowKey}
        />
        {hasActive ? (
          <p className="text-[12px] font-semibold text-[#1548cc]">1-Variable Lock active above.</p>
        ) : (
          <StartExperimentForm f={f} />
        )}
      </section>
      <ExperimentHistoryCard history={experimentsData.history} />
    </div>
  );
}
