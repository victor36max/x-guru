import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ExperimentRepairKey, RepairTableRow } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  type PostDto,
  type RepairDiagnosePayload,
  type RepairDiagnoseResponseDto,
  diagnoseRepair,
  queryKeys,
  startExperiment,
  useCheckedToggle,
} from "../../lib";

function derivePostRepairSignals(posts: readonly PostDto[]): Partial<RepairDiagnosePayload> {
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

function buildRepairDiagnosePayload(
  f: ReturnType<typeof useRepairFormFields>,
  postSignals: Partial<RepairDiagnosePayload>,
): RepairDiagnosePayload {
  const trimmedPrev = f.prevMedian.trim();
  const parsedPrev = trimmedPrev.length > 0 ? Number(trimmedPrev) : undefined;
  return {
    ...postSignals,
    medianViews: Math.max(0, Number(f.diagMedian) || 0),
    previousMedianViews:
      parsedPrev !== undefined && !Number.isNaN(parsedPrev) ? parsedPrev : undefined,
    hasSingleHitWithoutRepeatFormat: f.oneHitFlag,
    hatesOpeningApp: f.hatesApp,
  };
}

export function useRepairExperimentForm(baselineMedianViews: number, posts: readonly PostDto[]) {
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
