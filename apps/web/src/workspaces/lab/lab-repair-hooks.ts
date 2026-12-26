import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ExperimentRepairKey, RepairTableRow } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  type VaultLabPostDto,
  type RepairDiagnosePayload,
  type RepairDiagnoseResponseDto,
  diagnoseRepair,
  queryKeys,
  startExperiment,
  useCheckedToggle,
} from "../../lib";

function derivePostRepairSignals(
  posts: readonly VaultLabPostDto[],
): Partial<RepairDiagnosePayload> {
  if (posts.length === 0) return {};
  let totalViews = 0;
  let totalFollows = 0;
  let totalBookmarks = 0;
  let totalLikes = 0;
  let totalReplies = 0;
  for (const post of posts) {
    totalViews += post.views;
    totalFollows += post.followsAttributed;
    totalBookmarks += post.bookmarks;
    totalLikes += post.likes;
    totalReplies += post.replies;
  }
  return {
    followRate: totalViews > 0 ? totalFollows / totalViews : undefined,
    bookmarkToViewRate: totalViews > 0 ? totalBookmarks / totalViews : undefined,
    likesCount: totalLikes,
    repliesCount: totalReplies,
  };
}

function useRepairMutations(
  diagPayload: RepairDiagnosePayload,
  selectedRowKey: ExperimentRepairKey,
  hypothesis: string,
  variableChanged: string,
  onDiagnosed: (res: RepairDiagnoseResponseDto) => void,
  onStarted: () => void,
  onErr: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const diagMutation = useMutation({
    mutationFn: () => diagnoseRepair(diagPayload),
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
        beforeMedian: diagPayload.medianViews,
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
  const [prevMedian, setPrevMedian] = useState("");
  const [uniqueRepliers, setUniqueRepliers] = useState("");
  const [hatesApp, setHatesApp] = useState(false);
  const [oneHitFlag, setOneHitFlag] = useState(false);
  const [diagnosis, setDiagnosis] = useState<RepairDiagnoseResponseDto | null>(null);
  const [selectedRowKey, setSelectedRowKey] = useState<ExperimentRepairKey>("under_200_views");
  const [variableChanged, setVariableChanged] = useState(
    "Less polishing, more replies and quotes for two weeks",
  );
  const [hypothesis, setHypothesis] = useState("Clear 200-view audition door across next 10 posts");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const onHatesAppToggle = useCheckedToggle(setHatesApp);
  const onOneHitToggle = useCheckedToggle(setOneHitFlag);
  const onPickRow = useCallback((row: RepairTableRow) => {
    setSelectedRowKey(row.key);
    setVariableChanged(row.whatToChange);
    setHypothesis(`Fix "${row.symptom}" by changing 1 variable across 10 posts.`);
  }, []);
  return {
    diagMedian,
    setDiagMedian,
    prevMedian,
    setPrevMedian,
    uniqueRepliers,
    setUniqueRepliers,
    hatesApp,
    onHatesAppToggle,
    oneHitFlag,
    onOneHitToggle,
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

function parseOptionalNonNegative(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  const parsed = Number(trimmed);
  return Number.isNaN(parsed) || parsed < 0 ? undefined : parsed;
}

function buildRepairDiagnosePayload(
  f: ReturnType<typeof useRepairFormFields>,
  postSignals: Partial<RepairDiagnosePayload>,
): RepairDiagnosePayload {
  return {
    ...postSignals,
    medianViews: Math.max(0, Number(f.diagMedian) || 0),
    previousMedianViews: parseOptionalNonNegative(f.prevMedian),
    uniqueRepliersLast10Posts: parseOptionalNonNegative(f.uniqueRepliers),
    hasSingleHitWithoutRepeatFormat: f.oneHitFlag,
    hatesOpeningApp: f.hatesApp,
  };
}

function useRepairSubmitHandlers(
  f: ReturnType<typeof useRepairFormFields>,
  runDiagnose: () => void,
  runStart: () => void,
) {
  const onRunAutoDiagnose = useCallback(() => {
    runDiagnose();
  }, [runDiagnose]);
  const onStartSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (f.variableChanged.trim().length === 0 || f.hypothesis.trim().length === 0) {
        f.setErrorMsg("Hypothesis and single variable changed are required.");
        return;
      }
      runStart();
    },
    [f, runStart],
  );
  return { onRunAutoDiagnose, onStartSubmit };
}

export function useRepairExperimentForm(
  baselineMedianViews: number,
  posts: readonly VaultLabPostDto[],
) {
  const f = useRepairFormFields(baselineMedianViews);
  const postSignals = useMemo(() => derivePostRepairSignals(posts), [posts]);
  const diagPayload = useMemo(() => buildRepairDiagnosePayload(f, postSignals), [f, postSignals]);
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
    diagPayload,
    f.selectedRowKey,
    f.hypothesis,
    f.variableChanged,
    onDiagnosed,
    onStarted,
    f.setErrorMsg,
  );
  const handlers = useRepairSubmitHandlers(f, diagMutation.mutate, startMutation.mutate);
  return {
    ...f,
    ...handlers,
    isDiagnosing: diagMutation.isPending,
    isStarting: startMutation.isPending,
  };
}
