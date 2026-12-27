export type {
  AuthOperationOptions,
  Credential,
  CredentialInfo,
  CredentialStore,
} from "@earendil-works/pi-ai";
export {
  ensurePrivateFileExists,
  withPrivateFileLock,
  withPrivateFileLockSync,
  writePrivateFileAtomicSync,
} from "./atomic-file.js";
export {
  DEFAULT_AUTH_FILENAME,
  FileCredentialStore,
  isValidCredential,
  parseAuthFileRecord,
} from "./credential-store.js";
export {
  buildStandaloneCustomProvider,
  getApiStreamsForCompatibleApi,
  resolveConfigSecretValue,
  wrapBuiltinProviderWithConfig,
} from "./custom-providers.js";
export { parseJsonc, stripJsoncCommentsAndTrailingCommas } from "./jsonc.js";
export {
  DEFAULT_MODELS_FILENAME,
  isCompatibleApi,
  loadModelsJsonFile,
  modifyModelsJsonFile,
  parseModelsJsoncText,
  resolveModelsJsonPath,
  saveModelsJsonFile,
  type ValidateCustomProviderOptions,
  validateCustomProviderConfig,
  validateProviderId,
} from "./models-config.js";
export {
  HARDENED_CALLBACK_HEADERS,
  OAUTH_CALLBACK_PATH,
  OAuthCallbackRegistry,
  doesCallbackAcceptUrl,
  hasDuplicateQueryParams,
  type OAuthCallbackResponse,
} from "./oauth-callback.js";
export { isTerminalStatus } from "./oauth-events.js";
export {
  DEFAULT_ATTEMPT_TIMEOUT_MS,
  OAuthAttemptManager,
  type OAuthAttemptListener,
  type OAuthManagerOptions,
} from "./oauth-manager.js";
export {
  type ExecutePiImportInput,
  type PiImportOptions,
  executePiImport,
  isTempTestDataDir,
  previewPiImport,
} from "./pi-import.js";
export { createAiRuntime, type AiRuntime } from "./runtime.js";
export {
  DEFAULT_AI_DEFAULTS,
  DEFAULT_AI_SETTINGS_FILENAME,
  type UpdateAiDefaultsPatch,
  getOrCreateInstallationDeviceId,
  isThinkingLevel,
  loadAiDefaults,
  resolveAiSettingsPath,
  saveAiDefaults,
} from "./settings-store.js";
export * from "./types.js";
