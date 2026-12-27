import type { ExperimentRepairKey, RepairTableRow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type ExperimentsResponseDto,
  type VaultLabPostDto,
  buildLabDiagnoseAgentPrompt,
  useAskAgent,
} from "../../lib";
import { ActiveExperimentPanel } from "./lab-active-experiment";
import { ExperimentHistoryCard } from "./lab-experiment-history";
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

function RepairHeaderBar({
  f,
  onDiagnoseWithAgent,
}: {
  readonly f: ReturnType<typeof useRepairExperimentForm>;
  readonly onDiagnoseWithAgent: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-[#cbd5e1] pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[68ch]">
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Ch 22 Interactive 8-Row Repair Table &amp; 10-Post Experiment Lock
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Pick one repair row and lock that single variable for 10 posts.
          </p>
        </div>
        <Button
          className={BTN_PRIMARY}
          data-testid="lab-repair-ask-agent-btn"
          onClick={onDiagnoseWithAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Diagnose My Account with Agent</span>
        </Button>
      </div>
      <RepairDiagInputs f={f} />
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

interface LabRepairSectionProps {
  readonly rows: readonly RepairTableRow[];
  readonly experimentsData: ExperimentsResponseDto;
  readonly baselineMedianViews: number;
  readonly posts: readonly VaultLabPostDto[];
}

export function LabRepairSection({
  rows,
  experimentsData,
  baselineMedianViews,
  posts,
}: LabRepairSectionProps) {
  const { askAgent } = useAskAgent();
  const f = useRepairExperimentForm(baselineMedianViews, posts);
  const matchedKeys = useMemo(
    () => new Set(f.diagnosis?.matchedRows.map((r) => r.key) ?? []),
    [f.diagnosis],
  );
  const hasActive = experimentsData.active !== null;
  const handleDiagnoseWithAgent = useCallback(() => {
    askAgent(
      buildLabDiagnoseAgentPrompt("repair", "Ch 22 Repair Diagnosis", {
        baselineMedianViews,
        selectedRowKey: f.selectedRowKey,
        hasActiveExperiment: hasActive,
      }),
    );
  }, [askAgent, baselineMedianViews, f.selectedRowKey, hasActive]);
  return (
    <div className="space-y-5">
      {experimentsData.active === null ? null : (
        <ActiveExperimentPanel experiment={experimentsData.active} />
      )}
      <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
        <RepairHeaderBar f={f} onDiagnoseWithAgent={handleDiagnoseWithAgent} />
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
