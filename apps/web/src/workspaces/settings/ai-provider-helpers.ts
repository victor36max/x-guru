import type { CompatibleApi, ProviderSummaryDto } from "../../lib";

export const FEATURED_SUBSCRIPTION_ORDER: readonly string[] = [
  "xai",
  "anthropic",
  "openai-codex",
  "openai",
  "github-copilot",
  "openrouter",
  "kimi-coding",
  "meta",
  "radius",
];

const SUBSCRIPTION_SUBTITLES: Readonly<Record<string, string>> = {
  xai: "SuperGrok / X Premium (Device Code)",
  anthropic: "Claude Pro / Max (Browser OAuth)",
  "openai-codex": "ChatGPT Plus / Pro (Codex OAuth)",
  openai: "OpenAI ChatGPT Subscription",
  "github-copilot": "GitHub Copilot (Device Code)",
  openrouter: "OpenRouter OAuth",
  "kimi-coding": "Kimi Code Subscription (Device Code)",
  meta: "Meta Muse Subscription (Device Code)",
  radius: "Earendil Radius OAuth",
  "google-ai-ultra": "Google AI Ultra Plan",
};

export interface WireApiOption {
  value: CompatibleApi;
  label: string;
}

export const COMPATIBLE_API_OPTIONS: WireApiOption[] = [
  {
    value: "openai-completions",
    label: "OpenAI Completions (Ollama / LM Studio / vLLM / LiteLLM)",
  },
  { value: "openai-responses", label: "OpenAI Responses" },
  { value: "anthropic-messages", label: "Anthropic Messages" },
  { value: "google-generative-ai", label: "Google Generative AI" },
  { value: "mistral-conversations", label: "Mistral Conversations" },
];

export function getSubscriptionSubtitle(provider: ProviderSummaryDto): string {
  const custom = SUBSCRIPTION_SUBTITLES[provider.id];
  if (custom !== undefined) {
    return custom;
  }
  if (provider.oauthLabel !== null && provider.oauthLabel.trim().length > 0) {
    return provider.oauthLabel;
  }
  return `${provider.name} OAuth`;
}

export function sortSubscriptionProviders(
  providers: readonly ProviderSummaryDto[],
): readonly ProviderSummaryDto[] {
  return providers
    .filter((p) => p.supportsOAuth)
    .toSorted((left, right) => {
      if (left.connected !== right.connected) {
        return left.connected ? -1 : 1;
      }
      const leftIdx = FEATURED_SUBSCRIPTION_ORDER.indexOf(left.id);
      const rightIdx = FEATURED_SUBSCRIPTION_ORDER.indexOf(right.id);
      if (leftIdx !== -1 && rightIdx !== -1) {
        return leftIdx - rightIdx;
      }
      if (leftIdx !== -1) {
        return -1;
      }
      if (rightIdx !== -1) {
        return 1;
      }
      return left.name.localeCompare(right.name);
    });
}

export function getApiKeyProviders(
  providers: readonly ProviderSummaryDto[],
): readonly ProviderSummaryDto[] {
  return providers
    .filter((p) => p.supportsApiKey && !p.isCustom)
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export function getCustomProviders(
  providers: readonly ProviderSummaryDto[],
): readonly ProviderSummaryDto[] {
  return providers
    .filter((p) => p.isCustom || p.source === "builtin_override")
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export function formatCountdown(secondsRemaining: number): string {
  const clamped = Math.max(0, Math.floor(secondsRemaining));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatTokenExpiry(expiresAt: number | null): string | null {
  if (expiresAt === null || !Number.isFinite(expiresAt)) {
    return null;
  }
  const ms = expiresAt > 1e12 ? expiresAt : expiresAt * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
