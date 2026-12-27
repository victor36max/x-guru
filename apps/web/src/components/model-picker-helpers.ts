import {
  type ModelSummaryDto,
  type ProviderSummaryDto,
  THINKING_LEVEL_OPTIONS,
  type ThinkingLevel,
} from "../lib/ai-types";

export interface ModelPickerValue {
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ThinkingLevel;
}

export interface ProviderAuthBadge {
  readonly label: string;
  readonly tone: "green" | "cobalt" | "amber" | "neutral";
}

export interface GroupedProviderModels {
  readonly providerId: string;
  readonly providerName: string;
  readonly badge: ProviderAuthBadge;
  readonly models: readonly ModelSummaryDto[];
}

export const THINKING_LABELS: Readonly<Record<ThinkingLevel, string>> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra High",
  max: "Max",
};

const MODEL_KEY_SEP = "::";

export function encodeModelKey(providerId: string, modelId: string): string {
  return `${providerId}${MODEL_KEY_SEP}${modelId}`;
}

export function decodeModelKey(
  raw: string | null,
): { readonly providerId: string; readonly modelId: string } | null {
  if (raw === null) {
    return null;
  }
  const idx = raw.indexOf(MODEL_KEY_SEP);
  if (idx <= 0 || idx >= raw.length - MODEL_KEY_SEP.length) {
    return null;
  }
  return {
    providerId: raw.slice(0, idx),
    modelId: raw.slice(idx + MODEL_KEY_SEP.length),
  };
}

export function getProviderAuthBadge(provider?: ProviderSummaryDto): ProviderAuthBadge {
  if (provider === undefined) {
    return { label: "Configured", tone: "neutral" };
  }
  if (provider.authKind === "oauth") {
    return { label: "Subscription", tone: "green" };
  }
  if (provider.authKind === "api_key") {
    return { label: "API Key", tone: "cobalt" };
  }
  if (provider.authKind === "custom" || provider.isCustom) {
    return { label: "Custom", tone: "amber" };
  }
  if (provider.authKind === "env") {
    return { label: "Env Key", tone: "cobalt" };
  }
  return { label: "Not connected", tone: "neutral" };
}

export function groupModelsByProvider(
  models: readonly ModelSummaryDto[],
  providers: readonly ProviderSummaryDto[],
): readonly GroupedProviderModels[] {
  const providerMap = new Map<string, ProviderSummaryDto>();
  for (const provider of providers) {
    providerMap.set(provider.id, provider);
  }
  const grouped = new Map<string, ModelSummaryDto[]>();
  for (const model of models) {
    const existing = grouped.get(model.provider);
    if (existing === undefined) {
      grouped.set(model.provider, [model]);
    } else {
      existing.push(model);
    }
  }
  const groups: GroupedProviderModels[] = [];
  for (const [providerId, items] of grouped.entries()) {
    const provider = providerMap.get(providerId);
    groups.push({
      providerId,
      providerName: provider?.name ?? providerId,
      badge: getProviderAuthBadge(provider),
      models: items,
    });
  }
  return groups;
}

export function getAllowedThinkingLevels(
  model: ModelSummaryDto | undefined,
): readonly ThinkingLevel[] {
  if (model === undefined || !model.reasoning) {
    return [];
  }
  const allowed = THINKING_LEVEL_OPTIONS.filter((level) =>
    model.supportedThinkingLevels.includes(level),
  );
  return allowed.length > 0 ? allowed : ["off", "low", "medium", "high"];
}

export function clampThinkingLevel(
  requested: ThinkingLevel,
  model: ModelSummaryDto | undefined,
): ThinkingLevel {
  if (model === undefined || !model.reasoning) {
    return "off";
  }
  const allowed = getAllowedThinkingLevels(model);
  if (allowed.includes(requested)) {
    return requested;
  }
  if (allowed.includes("medium")) {
    return "medium";
  }
  return allowed[0] ?? "off";
}

export function formatContextWindow(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${String(Math.round(tokens / 100_000) / 10)}M`;
  }
  if (tokens >= 1000) {
    return `${String(Math.round(tokens / 1000))}K`;
  }
  return String(tokens);
}

const ENAMEL_BADGE_CLASSES: Readonly<Record<ProviderAuthBadge["tone"], string>> = {
  green: "border-[#22b14c] bg-[#0c261c] text-[#86efac]",
  cobalt: "border-[#1e5bff] bg-[#0f1f4d] text-[#bfdbfe]",
  amber: "border-[#ffc20e] bg-[#2a210c] text-[#fde68a]",
  neutral: "border-[#24345e] bg-[#080e24] text-[#94a3b8]",
};

const PORCELAIN_BADGE_CLASSES: Readonly<Record<ProviderAuthBadge["tone"], string>> = {
  green: "border-[#86efac] bg-[#ecfdf3] text-[#125c28]",
  cobalt: "border-[#bfdbfe] bg-[#eff4ff] text-[#1548cc]",
  amber: "border-[#fcd34d] bg-[#fffbeb] text-[#92400e]",
  neutral: "border-[#cbd5e1] bg-[#f1f5f9] text-[#475569]",
};

export function badgeClassesForTone(
  tone: ProviderAuthBadge["tone"],
  surface: "porcelain" | "enamel",
): string {
  return surface === "enamel" ? ENAMEL_BADGE_CLASSES[tone] : PORCELAIN_BADGE_CLASSES[tone];
}
