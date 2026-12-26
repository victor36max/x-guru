import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveDataDir } from "../node.js";
import { isPlainRecord } from "./client-helpers.js";
import type {
  ByokSecretCredentials,
  CredentialsStatus,
  LocalCredentialsFile,
  XApiCredentials,
} from "./types.js";

export const DEFAULT_CREDENTIALS_FILENAME = "credentials.json";

export interface CredentialsStoreOptions {
  readonly dataDir?: string;
  readonly env?: Record<string, string | undefined>;
}

function readOptionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseXApiCredentials(raw: unknown): XApiCredentials | undefined {
  if (!isPlainRecord(raw)) {
    return undefined;
  }
  const creds: XApiCredentials = {
    bearerToken: readOptionalString(raw, "bearerToken"),
    oauthAccessToken: readOptionalString(raw, "oauthAccessToken"),
    apiKey: readOptionalString(raw, "apiKey"),
    apiSecret: readOptionalString(raw, "apiSecret"),
    accessToken: readOptionalString(raw, "accessToken"),
    accessTokenSecret: readOptionalString(raw, "accessTokenSecret"),
  };
  return creds;
}

function parseByokCredentials(raw: unknown): ByokSecretCredentials | undefined {
  if (!isPlainRecord(raw)) {
    return undefined;
  }
  const creds: ByokSecretCredentials = {
    grokApiKey: readOptionalString(raw, "grokApiKey"),
    claudeApiKey: readOptionalString(raw, "claudeApiKey"),
    openaiApiKey: readOptionalString(raw, "openaiApiKey"),
    geminiApiKey: readOptionalString(raw, "geminiApiKey"),
  };
  return creds;
}

function readEnvString(
  env: Record<string, string | undefined>,
  ...keys: readonly string[]
): string | undefined {
  for (const key of keys) {
    const raw = env[key]?.trim();
    if (raw !== undefined && raw.length > 0) {
      return raw;
    }
  }
  return undefined;
}

export function resolveCredentialsPath(options: CredentialsStoreOptions = {}): string {
  const baseDir = options.dataDir?.trim();
  const dir = baseDir !== undefined && baseDir.length > 0 ? baseDir : resolveDataDir(options.env);
  return join(dir, DEFAULT_CREDENTIALS_FILENAME);
}

export function loadLocalCredentials(options: CredentialsStoreOptions = {}): LocalCredentialsFile {
  const path = resolveCredentialsPath(options);
  const env = options.env ?? process.env;

  let fileXapi: XApiCredentials | undefined;
  let fileByok: ByokSecretCredentials | undefined;
  let updatedAt: string | undefined;

  if (existsSync(path)) {
    const rawContent = readFileSync(path, "utf8");
    const parsed: unknown = JSON.parse(rawContent);
    if (isPlainRecord(parsed)) {
      fileXapi = parseXApiCredentials(parsed["xapi"]);
      fileByok = parseByokCredentials(parsed["byok"]);
      updatedAt = readOptionalString(parsed, "updatedAt");
    }
  }

  const mergedXapi: XApiCredentials = {
    bearerToken:
      fileXapi?.bearerToken ?? readEnvString(env, "XGURU_X_BEARER_TOKEN", "X_BEARER_TOKEN"),
    oauthAccessToken:
      fileXapi?.oauthAccessToken ??
      readEnvString(env, "XGURU_X_OAUTH_ACCESS_TOKEN", "X_OAUTH_ACCESS_TOKEN"),
    apiKey: fileXapi?.apiKey ?? readEnvString(env, "XGURU_X_API_KEY"),
    apiSecret: fileXapi?.apiSecret ?? readEnvString(env, "XGURU_X_API_SECRET"),
    accessToken: fileXapi?.accessToken ?? readEnvString(env, "XGURU_X_ACCESS_TOKEN"),
    accessTokenSecret:
      fileXapi?.accessTokenSecret ?? readEnvString(env, "XGURU_X_ACCESS_TOKEN_SECRET"),
  };

  const mergedByok: ByokSecretCredentials = {
    grokApiKey: fileByok?.grokApiKey ?? readEnvString(env, "XGURU_GROK_API_KEY", "XAI_API_KEY"),
    claudeApiKey:
      fileByok?.claudeApiKey ?? readEnvString(env, "XGURU_CLAUDE_API_KEY", "ANTHROPIC_API_KEY"),
    openaiApiKey:
      fileByok?.openaiApiKey ?? readEnvString(env, "XGURU_OPENAI_API_KEY", "OPENAI_API_KEY"),
    geminiApiKey:
      fileByok?.geminiApiKey ?? readEnvString(env, "XGURU_GEMINI_API_KEY", "GEMINI_API_KEY"),
  };

  return {
    xapi: mergedXapi,
    byok: mergedByok,
    updatedAt,
  };
}

function mergeSecretField(
  existingValue: string | undefined,
  patchValue: string | undefined,
): string | undefined {
  if (patchValue === undefined) {
    return existingValue;
  }
  const trimmed = patchValue.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function mergeXApiCredentials(
  existing: XApiCredentials | undefined,
  patch: XApiCredentials | undefined,
): XApiCredentials {
  return {
    bearerToken: mergeSecretField(existing?.bearerToken, patch?.bearerToken),
    oauthAccessToken: mergeSecretField(existing?.oauthAccessToken, patch?.oauthAccessToken),
    apiKey: mergeSecretField(existing?.apiKey, patch?.apiKey),
    apiSecret: mergeSecretField(existing?.apiSecret, patch?.apiSecret),
    accessToken: mergeSecretField(existing?.accessToken, patch?.accessToken),
    accessTokenSecret: mergeSecretField(existing?.accessTokenSecret, patch?.accessTokenSecret),
  };
}

function mergeByokCredentials(
  existing: ByokSecretCredentials | undefined,
  patch: ByokSecretCredentials | undefined,
): ByokSecretCredentials {
  return {
    grokApiKey: mergeSecretField(existing?.grokApiKey, patch?.grokApiKey),
    claudeApiKey: mergeSecretField(existing?.claudeApiKey, patch?.claudeApiKey),
    openaiApiKey: mergeSecretField(existing?.openaiApiKey, patch?.openaiApiKey),
    geminiApiKey: mergeSecretField(existing?.geminiApiKey, patch?.geminiApiKey),
  };
}

export function saveLocalCredentials(
  patch: LocalCredentialsFile,
  options: CredentialsStoreOptions = {},
): string {
  const path = resolveCredentialsPath(options);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });

  let existing: LocalCredentialsFile = {};
  if (existsSync(path)) {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (isPlainRecord(parsed)) {
      existing = {
        xapi: parseXApiCredentials(parsed["xapi"]),
        byok: parseByokCredentials(parsed["byok"]),
      };
    }
  }

  const next: LocalCredentialsFile = {
    xapi: mergeXApiCredentials(existing.xapi, patch.xapi),
    byok: mergeByokCredentials(existing.byok, patch.byok),
    updatedAt: new Date().toISOString(),
  };

  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}

export function maskSecret(secret: string | undefined): string | null {
  if (secret === undefined) {
    return null;
  }
  const trimmed = secret.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `••••${trimmed.slice(-4)}`;
}

export function getCredentialsStatus(options: CredentialsStoreOptions = {}): CredentialsStatus {
  const path = resolveCredentialsPath(options);
  const loaded = loadLocalCredentials(options);
  const bearer = loaded.xapi?.bearerToken;
  const userToken = loaded.xapi?.oauthAccessToken ?? loaded.xapi?.accessToken;

  const byokProvidersConfigured: ("grok" | "claude" | "openai" | "gemini")[] = [];
  if (loaded.byok?.grokApiKey !== undefined) {
    byokProvidersConfigured.push("grok");
  }
  if (loaded.byok?.claudeApiKey !== undefined) {
    byokProvidersConfigured.push("claude");
  }
  if (loaded.byok?.openaiApiKey !== undefined) {
    byokProvidersConfigured.push("openai");
  }
  if (loaded.byok?.geminiApiKey !== undefined) {
    byokProvidersConfigured.push("gemini");
  }

  return {
    credentialsPath: path,
    hasXApiBearerToken: bearer !== undefined && bearer.length > 0,
    hasXApiUserToken: userToken !== undefined && userToken.length > 0,
    maskedBearerToken: maskSecret(bearer),
    maskedUserToken: maskSecret(userToken),
    byokProvidersConfigured,
  };
}
