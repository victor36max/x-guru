import type { QueryClient } from "@tanstack/react-query";
import type {
  AiDefaultsDto,
  CustomProviderUpsertPayload,
  ModelsListResponseDto,
  OAuthAttemptSnapshotDto,
  PiImportPreviewDto,
  PiImportResultDto,
  ProviderSummaryDto,
  ProvidersListResponseDto,
  UpdateAiDefaultsPayload,
} from "./ai-types";
import { hasAllKeys, requestJson } from "./api-client";

export const aiQueryKeys = {
  providers: ["ai", "providers"] as const,
  models: ["ai", "models"] as const,
  piImportPreview: ["ai", "import-pi-preview"] as const,
};

export function invalidateAiProviderQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: aiQueryKeys.providers });
  void queryClient.invalidateQueries({ queryKey: aiQueryKeys.models });
}

const isProvidersListRes = (v: unknown): v is ProvidersListResponseDto =>
  hasAllKeys(v, ["providers", "defaults"]);
const isProviderRes = (v: unknown): v is { readonly provider: ProviderSummaryDto } =>
  hasAllKeys(v, ["provider"]);
const isDeleteProviderRes = (
  v: unknown,
): v is { readonly ok: boolean; readonly providerId: string } =>
  hasAllKeys(v, ["ok", "providerId"]);
const isModelsListRes = (v: unknown): v is ModelsListResponseDto =>
  hasAllKeys(v, ["models", "defaults"]);
const isDefaultsRes = (v: unknown): v is { readonly defaults: AiDefaultsDto } =>
  hasAllKeys(v, ["defaults"]);
const isPiPreviewRes = (v: unknown): v is PiImportPreviewDto =>
  hasAllKeys(v, ["available", "credentials", "customProviders"]);
const isPiImportRes = (v: unknown): v is PiImportResultDto =>
  hasAllKeys(v, [
    "importedCredentials",
    "skippedCredentials",
    "importedCustomProviders",
    "skippedCustomProviders",
  ]);
const isAttemptRes = (v: unknown): v is { readonly attempt: OAuthAttemptSnapshotDto } =>
  hasAllKeys(v, ["attempt"]);

export function fetchAiProviders(): Promise<ProvidersListResponseDto> {
  return requestJson("/api/ai/providers", isProvidersListRes);
}

export function setAiProviderApiKey(
  providerId: string,
  apiKey: string,
  env?: Readonly<Record<string, string>>,
): Promise<{ readonly provider: ProviderSummaryDto }> {
  return requestJson(`/api/ai/providers/${encodeURIComponent(providerId)}/api-key`, isProviderRes, {
    method: "POST",
    body: JSON.stringify(env === undefined ? { apiKey } : { apiKey, env }),
  });
}

export function deleteAiProviderCredential(
  providerId: string,
): Promise<{ readonly ok: boolean; readonly providerId: string }> {
  return requestJson(
    `/api/ai/providers/${encodeURIComponent(providerId)}/credential`,
    isDeleteProviderRes,
    { method: "DELETE" },
  );
}

export function upsertCustomAiProvider(
  providerId: string,
  payload: CustomProviderUpsertPayload,
): Promise<{ readonly provider: ProviderSummaryDto }> {
  return requestJson(`/api/ai/providers/custom/${encodeURIComponent(providerId)}`, isProviderRes, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteCustomAiProvider(
  providerId: string,
): Promise<{ readonly ok: boolean; readonly providerId: string }> {
  return requestJson(
    `/api/ai/providers/custom/${encodeURIComponent(providerId)}`,
    isDeleteProviderRes,
    { method: "DELETE" },
  );
}

export function fetchAiModels(options?: {
  readonly configuredOnly?: boolean;
  readonly providerId?: string;
}): Promise<ModelsListResponseDto> {
  const params = new URLSearchParams();
  if (options?.configuredOnly === false) {
    params.set("configuredOnly", "false");
  }
  if (options?.providerId !== undefined && options.providerId.trim().length > 0) {
    params.set("providerId", options.providerId.trim());
  }
  const qs = params.toString();
  const url = qs.length > 0 ? `/api/ai/models?${qs}` : "/api/ai/models";
  return requestJson(url, isModelsListRes);
}

export function patchAiDefaults(
  payload: UpdateAiDefaultsPayload,
): Promise<{ readonly defaults: AiDefaultsDto }> {
  return requestJson("/api/ai/defaults", isDefaultsRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchPiImportPreview(): Promise<PiImportPreviewDto> {
  return requestJson("/api/ai/import-pi/preview", isPiPreviewRes);
}

export function executePiImport(payload?: {
  readonly overwrite?: boolean;
  readonly providerIds?: readonly string[];
}): Promise<PiImportResultDto> {
  return requestJson("/api/ai/import-pi", isPiImportRes, {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export function startAiOAuth(
  providerId: string,
  authType: "oauth" | "api_key" = "oauth",
): Promise<{ readonly attempt: OAuthAttemptSnapshotDto }> {
  return requestJson("/api/ai/auth/start", isAttemptRes, {
    method: "POST",
    body: JSON.stringify({ providerId, authType }),
  });
}

export function answerAiOAuthPrompt(
  attemptId: string,
  value: string,
  promptId?: string,
): Promise<{ readonly attempt: OAuthAttemptSnapshotDto }> {
  return requestJson(`/api/ai/auth/answer/${encodeURIComponent(attemptId)}`, isAttemptRes, {
    method: "POST",
    body: JSON.stringify(promptId === undefined ? { value } : { value, promptId }),
  });
}

export function cancelAiOAuth(
  attemptId: string,
): Promise<{ readonly attempt: OAuthAttemptSnapshotDto }> {
  return requestJson(`/api/ai/auth/cancel/${encodeURIComponent(attemptId)}`, isAttemptRes, {
    method: "POST",
  });
}

export function openExternalAuthUrl(url: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const desktopOpener = window.xguruDesktop?.openExternalAuthUrl;
  if (typeof desktopOpener === "function") {
    void Promise.resolve(desktopOpener(url)).catch(() => {});
    return true;
  }
  const popup = window.open(url, "_blank", "noopener,noreferrer");
  return popup !== null;
}
