import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ExperimentRepairKey, RepairTableRow } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  type RepairDiagnoseResponseDto,
  diagnoseRepair,
  queryKeys,
  startExperiment,
} from "../../lib";

function useRepairMutations(
  diagMedian: string,
  selectedRowKey: ExperimentRepairKey,
  hypothesis: string,
  variableChanged: string,
  onDiagnosed: (res: RepairDiagnoseResponseDto) => void,
  onStarted: () => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const diagMutation = useMutation({
    mutationFn: () => diagnoseRepair({ medianViews: Math.max(0, Number(diagMedian) || 0) }),
    onSuccess: onDiagnosed,
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not run repair diagnosis.");
    },
  });
  const startMutation = useMutation({
    mutationFn: () =>
      startExperiment({
        repairRowKey: selectedRowKey,
        hypothesis: hypothesis.trim(),
        variableChanged: variableChanged.trim(),
        targetPosts: 10,
        beforeMedian: Math.max(0, Number(diagMedian) || 0),
      }),
    onSuccess: () => {
      onStarted();
      void queryClient.invalidateQueries({ queryKey: queryKeys.experiments });
    },
    onError: (e) => {
      onErr(e instanceof Error ? e.message : "Could not start experiment.");
    },
  });
  return { diagMutation, startMutation };
}

function useRepairFormFields(baselineMedianViews: number) {
  const [diagMedian, setDiagMedian] = useState(() => String(Math.round(baselineMedianViews)));
  const [diagnosis, setDiagnosis] = useState<RepairDiagnoseResponseDto | null>(null);
  const [selectedRowKey, setSelectedRowKey] = useState<ExperimentRepairKey>("under_200_views");
  const [variableChanged, setVariableChanged] = useState(
    "Less polishing, more replies and quotes for two weeks",
  );
  const [hypothesis, setHypothesis] = useState("Clear 200-view audition door across next 10 posts");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const onPickRow = useCallback((row: RepairTableRow) => {
    setSelectedRowKey(row.key);
    setVariableChanged(row.whatToChange);
    setHypothesis(`Fix "${row.symptom}" by changing 1 variable across 10 posts.`);
  }, []);
  return {
    diagMedian,
    setDiagMedian,
    diagnosis,
    setDiagnosis,
    selectedRowKey,
    setSelectedRowKey,
    variableChanged,
    setVariableChanged,
    hypothesis,
    setHypothesis,
    statusMsg,
    setStatusMsg,
    errorMsg,
    setErrorMsg,
    onPickRow,
  };
}

export function useRepairExperimentForm(baselineMedianViews: number) {
  const f = useRepairFormFields(baselineMedianViews);
  const onDiagnosed = useCallback(
    (res: RepairDiagnoseResponseDto) => {
      f.setDiagnosis(res);
      if (res.primaryMatch !== undefined) {
        f.setSelectedRowKey(res.primaryMatch.key);
        f.setVariableChanged(res.primaryMatch.whatToChange);
      }
      f.setErrorMsg(null);
    },
    [f],
  );
  const onStarted = useCallback(() => {
    f.setStatusMsg("Started locked 10-post single-variable experiment.");
    f.setErrorMsg(null);
  }, [f]);
  const { diagMutation, startMutation } = useRepairMutations(
    f.diagMedian,
    f.selectedRowKey,
    f.hypothesis,
    f.variableChanged,
    onDiagnosed,
    onStarted,
    f.setErrorMsg,
  );
  const onRunAutoDiagnose = useCallback(() => {
    diagMutation.mutate();
  }, [diagMutation]);
  const onStartSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (f.variableChanged.trim().length === 0 || f.hypothesis.trim().length === 0) {
        f.setErrorMsg("Hypothesis and single variable changed are required.");
        return;
      }
      startMutation.mutate();
    },
    [f, startMutation],
  );
  return {
    ...f,
    isDiagnosing: diagMutation.isPending,
    isStarting: startMutation.isPending,
    onRunAutoDiagnose,
    onStartSubmit,
  };
}
