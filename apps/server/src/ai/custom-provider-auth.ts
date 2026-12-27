import {
  type ApiKeyAuth,
  type AuthCheck,
  type AuthContext,
  type AuthResult,
  type ProviderHeaders,
  mergeHeaders,
} from "@earendil-works/pi-ai";
import { exec } from "node:child_process";
import type { CustomProviderConfig } from "./types.js";

function execCommandAsync(command: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    exec(command, { encoding: "utf8", timeout: 5000 }, (error, stdout) => {
      if (error !== null) {
        reject(new Error(error.message));
        return;
      }
      resolve(stdout);
    });
  });
}

export async function resolveConfigSecretValue(
  raw: string | undefined,
  ctx: AuthContext,
): Promise<string | undefined> {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.startsWith("$") && trimmed.length > 1) {
    const envVal = await ctx.env(trimmed.slice(1).trim());
    const cleaned = envVal?.trim();
    return cleaned !== undefined && cleaned.length > 0 ? cleaned : undefined;
  }
  if (trimmed.startsWith("!") && trimmed.length > 1) {
    const output = (await execCommandAsync(trimmed.slice(1).trim())).trim();
    return output.length > 0 ? output : undefined;
  }
  return trimmed;
}

export async function resolveHeaderMap(
  headers: ProviderHeaders | undefined,
  ctx: AuthContext,
): Promise<ProviderHeaders | undefined> {
  if (headers === undefined) {
    return undefined;
  }
  const entries = await Promise.all(
    Object.entries(headers).map(
      async ([key, val]): Promise<readonly [string, string | null] | null> => {
        if (val === null) {
          return [key, null];
        }
        if (val.startsWith("$") && val.length > 1) {
          const envVal = await ctx.env(val.slice(1).trim());
          return envVal !== undefined && envVal.length > 0 ? [key, envVal] : null;
        }
        return [key, val];
      },
    ),
  );
  const resolved: Record<string, string | null> = {};
  for (const item of entries) {
    if (item !== null) {
      resolved[item[0]] = item[1];
    }
  }
  return resolved;
}

function describeConfigKeySource(rawKey: string | undefined): string {
  if (rawKey === undefined || rawKey.trim().length === 0) {
    return "models.json (keyless)";
  }
  if (rawKey.startsWith("$")) {
    return rawKey.slice(1).trim();
  }
  if (rawKey.startsWith("!")) {
    return "models.json (!cmd)";
  }
  return "models.json";
}

async function checkCustomApiKey(
  config: CustomProviderConfig,
  ctx: AuthContext,
  storedKey: string | undefined,
): Promise<AuthCheck | undefined> {
  if (storedKey !== undefined && storedKey.trim().length > 0) {
    return { type: "api_key", source: "Stored API key" };
  }
  if (config.apiKey !== undefined && config.apiKey.trim().length > 0) {
    if (config.apiKey.startsWith("$")) {
      const val = await ctx.env(config.apiKey.slice(1).trim());
      return val !== undefined && val.trim().length > 0
        ? { type: "api_key", source: config.apiKey.slice(1).trim() }
        : undefined;
    }
    return { type: "api_key", source: describeConfigKeySource(config.apiKey) };
  }
  return config.baseUrl !== undefined && config.baseUrl.length > 0
    ? { type: "api_key", source: "models.json (keyless)" }
    : undefined;
}

async function resolveCustomApiKey(
  config: CustomProviderConfig,
  ctx: AuthContext,
  storedKeyRaw: string | undefined,
): Promise<AuthResult | undefined> {
  const storedKey = storedKeyRaw?.trim();
  const configKey =
    storedKey !== undefined && storedKey.length > 0
      ? storedKey
      : await resolveConfigSecretValue(config.apiKey, ctx);
  const effectiveKey =
    configKey ?? (config.baseUrl !== undefined && config.baseUrl.length > 0 ? "local" : undefined);
  if (effectiveKey === undefined) {
    return undefined;
  }
  const baseHeaders = await resolveHeaderMap(config.headers, ctx);
  const headers =
    config.authHeader === true && effectiveKey.length > 0
      ? mergeHeaders(baseHeaders, { Authorization: `Bearer ${effectiveKey}` })
      : baseHeaders;
  return {
    auth: { apiKey: effectiveKey, baseUrl: config.baseUrl, headers },
    source:
      storedKey !== undefined && storedKey.length > 0
        ? "Stored API key"
        : describeConfigKeySource(config.apiKey),
  };
}

export function createCustomApiKeyAuth(
  providerId: string,
  config: CustomProviderConfig,
): ApiKeyAuth {
  return {
    name: `${config.name ?? providerId} API key`,
    check: ({ ctx, credential }) => checkCustomApiKey(config, ctx, credential?.key),
    resolve: ({ ctx, credential }) => resolveCustomApiKey(config, ctx, credential?.key),
  };
}
