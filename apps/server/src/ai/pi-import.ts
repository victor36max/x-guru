import type { Credential, CredentialStore } from "@earendil-works/pi-ai";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { ValidationError } from "../http-utils.js";
import { DEFAULT_AUTH_FILENAME, parseAuthFileRecord } from "./credential-store.js";
import {
  DEFAULT_MODELS_FILENAME,
  loadModelsJsonFile,
  modifyModelsJsonFile,
  parseModelsJsoncText,
} from "./models-config.js";
import type {
  CustomProviderConfig,
  PiImportCredentialPreview,
  PiImportCustomProviderPreview,
  PiImportPreviewDto,
  PiImportResultDto,
} from "./types.js";

function normalizeRealPath(pathValue: string): string {
  const abs = resolve(pathValue);
  try {
    return realpathSync(abs);
  } catch {
    return abs;
  }
}

export function isTempTestDataDir(
  dataDir: string,
  env?: Record<string, string | undefined>,
): boolean {
  const sourceEnv = env ?? process.env;
  if (sourceEnv["VITEST"] === "true" || sourceEnv["NODE_ENV"] === "test") {
    return true;
  }
  const normalizedData = normalizeRealPath(dataDir);
  const candidates = [normalizeRealPath(tmpdir()), "/tmp", "/private/tmp"];
  return candidates.some(
    (prefix) => normalizedData === prefix || normalizedData.startsWith(`${prefix}${sep}`),
  );
}

export interface PiImportOptions {
  readonly dataDir: string;
  readonly credentialStore: CredentialStore;
  readonly env?: Record<string, string | undefined>;
  readonly explicitPiAgentDir?: string;
}

function resolvePiSourceDir(options: PiImportOptions): {
  readonly available: boolean;
  readonly disabledReason: string | null;
  readonly piAgentDir: string | null;
} {
  if (options.explicitPiAgentDir !== undefined && options.explicitPiAgentDir.trim().length > 0) {
    return {
      available: true,
      disabledReason: null,
      piAgentDir: resolve(options.explicitPiAgentDir.trim()),
    };
  }
  if (isTempTestDataDir(options.dataDir, options.env)) {
    return {
      available: false,
      disabledReason: "Pi import is disabled when XGURU_DATA_DIR is a temporary test directory.",
      piAgentDir: null,
    };
  }
  const envHome = options.env?.["HOME"]?.trim();
  const home = envHome !== undefined && envHome.length > 0 ? envHome : homedir();
  return {
    available: true,
    disabledReason: null,
    piAgentDir: join(home, ".pi", "agent"),
  };
}

function readPiAuthRecords(piAgentDir: string): {
  readonly exists: boolean;
  readonly records: Readonly<Record<string, Credential>>;
} {
  const authPath = join(piAgentDir, DEFAULT_AUTH_FILENAME);
  if (!existsSync(authPath)) {
    return { exists: false, records: {} };
  }
  try {
    const raw = readFileSync(authPath, "utf8").trim();
    return raw.length === 0
      ? { exists: true, records: {} }
      : { exists: true, records: parseAuthFileRecord(JSON.parse(raw)) };
  } catch {
    return { exists: true, records: {} };
  }
}

function readPiModelsRecords(piAgentDir: string): {
  readonly exists: boolean;
  readonly providers: Readonly<Record<string, CustomProviderConfig>>;
} {
  const modelsPath = join(piAgentDir, DEFAULT_MODELS_FILENAME);
  if (!existsSync(modelsPath)) {
    return { exists: false, providers: {} };
  }
  try {
    return {
      exists: true,
      providers: parseModelsJsoncText(readFileSync(modelsPath, "utf8")).providers,
    };
  } catch {
    return { exists: true, providers: {} };
  }
}

export async function previewPiImport(options: PiImportOptions): Promise<PiImportPreviewDto> {
  const source = resolvePiSourceDir(options);
  if (!source.available || source.piAgentDir === null) {
    return {
      available: false,
      disabledReason: source.disabledReason,
      piAgentDir: null,
      hasAuthFile: false,
      hasModelsFile: false,
      credentials: [],
      customProviders: [],
    };
  }

  const piAuth = readPiAuthRecords(source.piAgentDir);
  const piModels = readPiModelsRecords(source.piAgentDir);
  const existingCreds = await options.credentialStore.list();
  const existingCredSet = new Set(existingCreds.map((c) => c.providerId));
  const existingModels = loadModelsJsonFile(options.dataDir);

  const credentials: PiImportCredentialPreview[] = Object.entries(piAuth.records).map(
    ([providerId, cred]) => ({
      providerId,
      type: cred.type,
      expiresAt: cred.type === "oauth" ? cred.expires : null,
      alreadyExists: existingCredSet.has(providerId),
    }),
  );

  const customProviders: PiImportCustomProviderPreview[] = Object.entries(piModels.providers).map(
    ([providerId, cfg]) => ({
      providerId,
      name: cfg.name ?? providerId,
      api: cfg.api ?? null,
      baseUrl: cfg.baseUrl ?? null,
      modelCount: cfg.models?.length ?? 0,
      alreadyExists: providerId in existingModels.providers,
    }),
  );

  return {
    available: true,
    disabledReason: null,
    piAgentDir: source.piAgentDir,
    hasAuthFile: piAuth.exists,
    hasModelsFile: piModels.exists,
    credentials,
    customProviders,
  };
}

export interface ExecutePiImportInput {
  readonly overwrite?: boolean;
  readonly providerIds?: readonly string[];
}

async function importCredentialsFromPi(
  store: CredentialStore,
  records: Readonly<Record<string, Credential>>,
  filterSet: ReadonlySet<string> | null,
  overwrite: boolean,
): Promise<{ readonly imported: readonly string[]; readonly skipped: readonly string[] }> {
  const entries = Object.entries(records).filter(
    ([providerId]) => filterSet === null || filterSet.has(providerId),
  );
  const outcomes = await Promise.all(
    entries.map(async ([providerId, cred]): Promise<{ providerId: string; imported: boolean }> => {
      let imported = false;
      await store.modify(providerId, (current) => {
        const next = current !== undefined && !overwrite ? undefined : cred;
        if (next !== undefined) {
          imported = true;
        }
        return Promise.resolve(next);
      });
      return { providerId, imported };
    }),
  );
  return {
    imported: outcomes.filter((o) => o.imported).map((o) => o.providerId),
    skipped: outcomes.filter((o) => !o.imported).map((o) => o.providerId),
  };
}

function importModelsFromPi(
  dataDir: string,
  providers: Readonly<Record<string, CustomProviderConfig>>,
  filterSet: ReadonlySet<string> | null,
  overwrite: boolean,
): Promise<{ readonly imported: readonly string[]; readonly skipped: readonly string[] }> {
  return modifyModelsJsonFile(dataDir, (currentModels) => {
    const nextProviders: Record<string, CustomProviderConfig> = { ...currentModels.providers };
    const imported: string[] = [];
    const skipped: string[] = [];
    for (const [providerId, cfg] of Object.entries(providers)) {
      if (filterSet !== null && !filterSet.has(providerId)) {
        continue;
      }
      if (providerId in nextProviders && !overwrite) {
        skipped.push(providerId);
        continue;
      }
      nextProviders[providerId] = cfg;
      imported.push(providerId);
    }
    return {
      next: imported.length > 0 ? { providers: nextProviders } : undefined,
      result: { imported, skipped },
    };
  });
}

export async function executePiImport(
  options: PiImportOptions,
  input: ExecutePiImportInput = {},
): Promise<PiImportResultDto> {
  const source = resolvePiSourceDir(options);
  if (!source.available || source.piAgentDir === null) {
    throw new ValidationError(source.disabledReason ?? "Pi import is unavailable.");
  }
  const overwrite = input.overwrite === true;
  const filterSet =
    input.providerIds !== undefined && input.providerIds.length > 0
      ? new Set(input.providerIds)
      : null;

  const piAuth = readPiAuthRecords(source.piAgentDir);
  const piModels = readPiModelsRecords(source.piAgentDir);
  const credRes = await importCredentialsFromPi(
    options.credentialStore,
    piAuth.records,
    filterSet,
    overwrite,
  );
  const modelRes = await importModelsFromPi(
    options.dataDir,
    piModels.providers,
    filterSet,
    overwrite,
  );

  return {
    importedCredentials: credRes.imported,
    skippedCredentials: credRes.skipped,
    importedCustomProviders: modelRes.imported,
    skippedCustomProviders: modelRes.skipped,
  };
}
