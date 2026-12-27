import {
  type ApiKeyAuth,
  type AuthCheck,
  type AuthContext,
  type AuthResult,
  type Provider,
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
  const hasExplicitKey = config.apiKey !== undefined && config.apiKey.trim().length > 0;
  const effectiveKey =
    configKey ??
    (!hasExplicitKey && config.baseUrl !== undefined && config.baseUrl.length > 0
      ? "local"
      : undefined);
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

function applyAuthHeaderIfRequested(
  headers: ProviderHeaders | undefined,
  apiKey: string | undefined,
  authHeader: boolean | undefined,
): ProviderHeaders | undefined {
  return authHeader === true && apiKey !== undefined && apiKey.length > 0
    ? mergeHeaders(headers, { Authorization: `Bearer ${apiKey}` })
    : headers;
}

function withFallbackBaseUrl(
  resolved: AuthResult | undefined,
  baseUrl: string | undefined,
): AuthResult | undefined {
  if (resolved === undefined || resolved.auth.baseUrl !== undefined || baseUrl === undefined) {
    return resolved;
  }
  return { ...resolved, auth: { ...resolved.auth, baseUrl } };
}

function hasExplicitConfigApiKey(config: CustomProviderConfig): boolean {
  return config.apiKey !== undefined && config.apiKey.trim().length > 0;
}

async function resolveBuiltinWithOverride(
  builtinAuth: ApiKeyAuth | undefined,
  customAuth: ApiKeyAuth,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
  input: Parameters<ApiKeyAuth["resolve"]>[0],
) {
  if (hasExplicitConfigApiKey(config)) {
    return withFallbackBaseUrl(await customAuth.resolve(input), baseUrl);
  }
  const baseResolved = builtinAuth === undefined ? undefined : await builtinAuth.resolve(input);
  if (baseResolved === undefined) {
    return withFallbackBaseUrl(await customAuth.resolve(input), baseUrl);
  }
  const extraHeaders = await resolveHeaderMap(config.headers, input.ctx);
  const mergedHeaders = mergeHeaders(baseResolved.auth.headers, extraHeaders);
  return {
    ...baseResolved,
    auth: {
      ...baseResolved.auth,
      baseUrl: baseUrl ?? baseResolved.auth.baseUrl,
      headers: applyAuthHeaderIfRequested(
        mergedHeaders,
        baseResolved.auth.apiKey,
        config.authHeader,
      ),
    },
  };
}

export function wrapBuiltinApiKey(
  builtin: Provider,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
): ApiKeyAuth | undefined {
  const builtinAuth = builtin.auth.apiKey;
  const explicitKey = hasExplicitConfigApiKey(config);
  if (
    !explicitKey &&
    config.headers === undefined &&
    config.baseUrl === undefined &&
    config.authHeader !== true
  ) {
    return builtinAuth;
  }
  const customAuth = createCustomApiKeyAuth(builtin.id, config);
  const login =
    builtinAuth?.login === undefined
      ? undefined
      : (interaction: Parameters<NonNullable<ApiKeyAuth["login"]>>[0]) =>
          builtinAuth.login!(interaction);

  return {
    name: builtinAuth?.name ?? `${builtin.name} API key`,
    login,
    check: async (input) => {
      if (explicitKey) {
        return customAuth.check?.(input);
      }
      const found = builtinAuth?.check === undefined ? undefined : await builtinAuth.check(input);
      return found ?? customAuth.check?.(input);
    },
    resolve: (input) => resolveBuiltinWithOverride(builtinAuth, customAuth, config, baseUrl, input),
  };
}
