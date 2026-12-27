import {
  type AuthType,
  type CredentialStore,
  type MutableModels,
  createModels,
} from "@earendil-works/pi-ai";
import { resolveDataDir } from "@x-guru/core/node";
import { FileCredentialStore } from "./credential-store.js";
import { OAuthAttemptManager, type OAuthAttemptListener } from "./oauth-manager.js";
import { type ExecutePiImportInput, executePiImport, previewPiImport } from "./pi-import.js";
import {
  type ProviderRegistryState,
  type RuntimeCore,
  createServerAuthContext,
  deleteCustomProviderEntry,
  listProvidersSorted,
  mapModelSummary,
  reloadProvidersIntoModels,
  resolveProviderAlias,
  setProviderKey,
  upsertCustomProviderEntry,
} from "./runtime-providers.js";
import {
  type UpdateAiDefaultsPatch,
  getOrCreateInstallationDeviceId,
  loadAiDefaults,
  saveAiDefaults,
} from "./settings-store.js";
import type {
  AiDefaultsConfig,
  AiRuntimeOptions,
  ModelSummaryDto,
  OAuthAttemptSnapshot,
  PiImportPreviewDto,
  PiImportResultDto,
  ProviderSummaryDto,
} from "./types.js";

export interface AiRuntime {
  readonly dataDir: string;
  readonly credentialStore: CredentialStore;
  readonly models: MutableModels;
  readonly resolveProviderId: (providerId: string) => string;
  readonly reloadCustomProviders: () => void;
  readonly listProviders: () => Promise<readonly ProviderSummaryDto[]>;
  readonly setProviderApiKey: (
    providerId: string,
    apiKey: string,
    env?: Record<string, string>,
  ) => Promise<ProviderSummaryDto>;
  readonly deleteProviderCredential: (providerId: string) => Promise<void>;
  readonly upsertCustomProvider: (
    providerId: string,
    rawConfig: unknown,
  ) => Promise<ProviderSummaryDto>;
  readonly deleteCustomProvider: (providerId: string) => Promise<void>;
  readonly listModels: (options?: {
    readonly configuredOnly?: boolean;
    readonly providerId?: string;
  }) => Promise<readonly ModelSummaryDto[]>;
  readonly getDefaults: () => AiDefaultsConfig;
  readonly updateDefaults: (patch: UpdateAiDefaultsPatch) => AiDefaultsConfig;
  readonly previewPiImport: () => Promise<PiImportPreviewDto>;
  readonly importFromPi: (input?: ExecutePiImportInput) => Promise<PiImportResultDto>;
  readonly startAuth: (
    providerId: string,
    authType?: AuthType,
    callbackOrigin?: string,
  ) => OAuthAttemptSnapshot;
  readonly getAuthAttempt: (attemptId: string) => OAuthAttemptSnapshot | undefined;
  readonly subscribeAuthAttempt: (
    attemptId: string,
    listener: OAuthAttemptListener,
  ) => { readonly snapshot: OAuthAttemptSnapshot; readonly unsubscribe: () => void } | null;
  readonly answerAuthPrompt: (
    attemptId: string,
    value: string,
    promptId?: string,
  ) => OAuthAttemptSnapshot;
  readonly cancelAuthAttempt: (attemptId: string) => OAuthAttemptSnapshot;
  readonly handleOAuthCallback: (
    requestUrl: string,
  ) => ReturnType<OAuthAttemptManager["handleCallback"]>;
  readonly close: () => void;
}

async function listRuntimeModels(
  core: RuntimeCore,
  opts?: { readonly configuredOnly?: boolean; readonly providerId?: string },
): Promise<readonly ModelSummaryDto[]> {
  const pid = opts?.providerId === undefined ? undefined : resolveProviderAlias(opts.providerId);
  const raw =
    opts?.configuredOnly === false
      ? core.models.getModels(pid)
      : await core.models.getAvailable(pid);
  return raw.map((m) => mapModelSummary(m, core.state.customProviderIds.has(m.provider)));
}

async function runPiImportAndReload(
  core: RuntimeCore,
  options: AiRuntimeOptions,
  input?: ExecutePiImportInput,
): Promise<PiImportResultDto> {
  const result = await executePiImport(
    {
      dataDir: core.dataDir,
      credentialStore: core.credentialStore,
      env: options.env,
      explicitPiAgentDir: options.piAgentDir,
    },
    input,
  );
  if (result.importedCustomProviders.length > 0) {
    core.reload();
  }
  return result;
}

function buildAiRuntimeFacade(
  core: RuntimeCore,
  oauthManager: OAuthAttemptManager,
  options: AiRuntimeOptions,
  nowFn: () => Date,
): AiRuntime {
  const piOpts = {
    dataDir: core.dataDir,
    credentialStore: core.credentialStore,
    env: options.env,
    explicitPiAgentDir: options.piAgentDir,
  };
  return {
    dataDir: core.dataDir,
    credentialStore: core.credentialStore,
    models: core.models,
    resolveProviderId: resolveProviderAlias,
    reloadCustomProviders: core.reload,
    listProviders: () => listProvidersSorted(core),
    setProviderApiKey: (id, key, env) => setProviderKey(core, id, key, env),
    deleteProviderCredential: (id) => core.credentialStore.delete(resolveProviderAlias(id)),
    upsertCustomProvider: (id, raw) => upsertCustomProviderEntry(core, id, raw),
    deleteCustomProvider: (id) => deleteCustomProviderEntry(core, id),
    listModels: (opts) => listRuntimeModels(core, opts),
    getDefaults: () => loadAiDefaults(core.dataDir),
    updateDefaults: (patch) => saveAiDefaults(core.dataDir, patch, nowFn().toISOString()),
    previewPiImport: () => previewPiImport(piOpts),
    importFromPi: (input) => runPiImportAndReload(core, options, input),
    startAuth: (id, authType = "oauth", origin) =>
      oauthManager.startAttempt(resolveProviderAlias(id), authType, origin),
    getAuthAttempt: (id) => oauthManager.getAttempt(id),
    subscribeAuthAttempt: (id, listener) => oauthManager.subscribe(id, listener),
    answerAuthPrompt: (id, val, pid) => oauthManager.answerPrompt(id, val, pid),
    cancelAuthAttempt: (id) => oauthManager.cancelAttempt(id),
    handleOAuthCallback: (url) => oauthManager.handleCallback(url),
    close: () => {
      oauthManager.closeAll();
    },
  };
}

export function createAiRuntime(options: AiRuntimeOptions = {}): AiRuntime {
  const nowFn = options.now ?? (() => new Date());
  const dataDir =
    options.dataDir !== undefined && options.dataDir.trim().length > 0
      ? options.dataDir.trim()
      : resolveDataDir(options.env);
  const credentialStore = options.credentialStore ?? FileCredentialStore.forDataDir(dataDir);
  const models = createModels({
    credentials: credentialStore,
    authContext: createServerAuthContext(options.env),
  });
  const state: ProviderRegistryState = {
    customProviderIds: new Set(),
    overrideProviderIds: new Set(),
    customConfigs: new Map(),
  };
  const reload = () => {
    reloadProvidersIntoModels(models, dataDir, state);
  };
  reload();
  const core: RuntimeCore = { dataDir, credentialStore, models, state, reload };
  const oauthManager = new OAuthAttemptManager({
    getModels: () => models,
    getDeviceId: () => getOrCreateInstallationDeviceId(dataDir, nowFn().toISOString()),
    now: nowFn,
    attemptTimeoutMs: options.attemptTimeoutMs,
    publicCallbackOrigin: options.publicCallbackOrigin,
  });
  return buildAiRuntimeFacade(core, oauthManager, options, nowFn);
}
