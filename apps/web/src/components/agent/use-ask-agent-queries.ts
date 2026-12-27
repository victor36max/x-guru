import { useQuery } from "@tanstack/react-query";
import {
  type AgentSessionRecordDto,
  agentQueryKeys,
  aiQueryKeys,
  fetchAgentSession,
  fetchAgentSessions,
  fetchAgentSkills,
  fetchAiModels,
} from "../../lib";
import type { ModelPickerValue } from "../model-picker";

export function useAgentDrawerQueries(
  open: boolean,
  activeSessionId: string | null,
  isStreaming: boolean,
  isDeleting: boolean,
) {
  const skillsQuery = useQuery({
    queryKey: agentQueryKeys.skills,
    queryFn: fetchAgentSkills,
    enabled: open,
    staleTime: 300_000,
  });
  const sessionsQuery = useQuery({
    queryKey: agentQueryKeys.sessions,
    queryFn: fetchAgentSessions,
    enabled: open,
    staleTime: 10_000,
  });
  const sessionQuery = useQuery({
    queryKey: agentQueryKeys.session(activeSessionId ?? ""),
    queryFn: () => fetchAgentSession(activeSessionId ?? ""),
    enabled: open && activeSessionId !== null && !isStreaming && !isDeleting,
    staleTime: 5_000,
  });
  const modelsQuery = useQuery({
    queryKey: aiQueryKeys.models,
    queryFn: () => fetchAiModels({ configuredOnly: true }),
    enabled: open,
    staleTime: 15_000,
  });
  return { skillsQuery, sessionsQuery, sessionQuery, modelsQuery };
}

function getQueryErrorMessage(
  label: string,
  query: { readonly isError: boolean; readonly error: unknown },
): string | null {
  if (!query.isError) return null;
  const detail = query.error instanceof Error ? query.error.message : "Request failed.";
  return `${label}: ${detail}`;
}

export function resolveDrawerQueryError(
  q: ReturnType<typeof useAgentDrawerQueries>,
): string | null {
  return (
    getQueryErrorMessage("Could not load session transcript", q.sessionQuery) ??
    getQueryErrorMessage("Could not load AI models", q.modelsQuery) ??
    getQueryErrorMessage("Could not load agent sessions", q.sessionsQuery) ??
    getQueryErrorMessage("Could not load robot skills", q.skillsQuery)
  );
}

export function resolveModelValue(
  modelOverride: ModelPickerValue | null,
  sessionRecord: AgentSessionRecordDto | undefined,
  defaults: ModelPickerValue | undefined,
): ModelPickerValue {
  if (modelOverride !== null) return modelOverride;
  if (sessionRecord !== undefined && sessionRecord.modelId !== null) {
    return {
      providerId: sessionRecord.providerId,
      modelId: sessionRecord.modelId,
      thinkingLevel: sessionRecord.thinkingLevel,
    };
  }
  return defaults ?? { providerId: null, modelId: null, thinkingLevel: "off" };
}
