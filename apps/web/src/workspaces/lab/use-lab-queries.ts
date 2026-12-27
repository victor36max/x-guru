import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  fetchConversions,
  fetchCrmSummary,
  fetchExperiments,
  fetchHealthHistory,
  fetchIntros,
  fetchLabBatches,
  fetchProfile,
  fetchPublishedPostRecords,
  fetchRepairRows,
  fetchResurrectionCandidates,
  fetchStories,
  fetchToday,
  fetchTopicShapeMatrix,
  queryKeys,
} from "../../lib";

function useLabDiagnosticsQueries() {
  const matrixQuery = useQuery({
    queryKey: [...queryKeys.matrix, 0] as const,
    queryFn: () => fetchTopicShapeMatrix(0),
    staleTime: 30_000,
  });
  const repairQuery = useQuery({
    queryKey: queryKeys.repairRows,
    queryFn: fetchRepairRows,
    staleTime: 60_000,
  });
  const resurrectionQuery = useQuery({
    queryKey: queryKeys.resurrection,
    queryFn: fetchResurrectionCandidates,
    staleTime: 30_000,
  });
  const conversionsQuery = useQuery({
    queryKey: queryKeys.conversions,
    queryFn: fetchConversions,
    staleTime: 30_000,
  });
  return { matrixQuery, repairQuery, resurrectionQuery, conversionsQuery };
}

function useLabContextQueries() {
  const introsQuery = useQuery({
    queryKey: queryKeys.intros,
    queryFn: fetchIntros,
    staleTime: 30_000,
  });
  const storiesQuery = useQuery({
    queryKey: queryKeys.stories,
    queryFn: fetchStories,
    staleTime: 30_000,
  });
  const crmQuery = useQuery({
    queryKey: queryKeys.crm,
    queryFn: fetchCrmSummary,
    staleTime: 30_000,
  });
  const todayQuery = useQuery({
    queryKey: queryKeys.today,
    queryFn: fetchToday,
    staleTime: 30_000,
  });
  return { introsQuery, storiesQuery, crmQuery, todayQuery };
}

export function useLabWorkspaceQueries() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 15_000,
    retryOnMount: false,
  });
  const batchesQuery = useQuery({
    queryKey: queryKeys.batches,
    queryFn: fetchLabBatches,
    staleTime: 15_000,
  });
  const postsQuery = useQuery({
    queryKey: queryKeys.postsPublished,
    queryFn: fetchPublishedPostRecords,
    staleTime: 15_000,
  });
  const experimentsQuery = useQuery({
    queryKey: queryKeys.experiments,
    queryFn: fetchExperiments,
    staleTime: 15_000,
  });
  const healthQuery = useQuery({
    queryKey: queryKeys.healthHistory,
    queryFn: fetchHealthHistory,
    staleTime: 15_000,
  });
  const diag = useLabDiagnosticsQueries();
  const ctx = useLabContextQueries();
  const refetchCore = useCallback(() => {
    void profileQuery.refetch();
    void batchesQuery.refetch();
    void postsQuery.refetch();
    void healthQuery.refetch();
    void experimentsQuery.refetch();
  }, [batchesQuery, experimentsQuery, healthQuery, postsQuery, profileQuery]);
  return {
    profileQuery,
    batchesQuery,
    postsQuery,
    experimentsQuery,
    healthQuery,
    ...diag,
    ...ctx,
    refetchCore,
  };
}
