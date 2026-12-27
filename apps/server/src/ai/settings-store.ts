import type { ModelThinkingLevel } from "@earendil-works/pi-ai";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ValidationError } from "../http-utils.js";
import { withPrivateFileLockSync, writePrivateFileAtomicSync } from "./atomic-file.js";
import { type AiDefaultsConfig, type AiSettingsFile, THINKING_LEVEL_OPTIONS } from "./types.js";

export const DEFAULT_AI_SETTINGS_FILENAME = "ai-settings.json";

export const DEFAULT_AI_DEFAULTS: AiDefaultsConfig = {
  providerId: null,
  modelId: null,
  thinkingLevel: "medium",
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isThinkingLevel(value: string): value is ModelThinkingLevel {
  return (THINKING_LEVEL_OPTIONS as readonly string[]).includes(value);
}

export function resolveAiSettingsPath(dataDir: string): string {
  return join(dataDir, DEFAULT_AI_SETTINGS_FILENAME);
}

function readSettingsFile(dataDir: string): AiSettingsFile {
  const filePath = resolveAiSettingsPath(dataDir);
  if (!existsSync(filePath)) {
    return { defaults: { ...DEFAULT_AI_DEFAULTS } };
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
    if (!isPlainRecord(parsed)) {
      return { defaults: { ...DEFAULT_AI_DEFAULTS } };
    }
    const rawDefaults = isPlainRecord(parsed["defaults"]) ? parsed["defaults"] : {};
    const providerId =
      typeof rawDefaults["providerId"] === "string" && rawDefaults["providerId"].trim().length > 0
        ? rawDefaults["providerId"].trim()
        : null;
    const modelId =
      typeof rawDefaults["modelId"] === "string" && rawDefaults["modelId"].trim().length > 0
        ? rawDefaults["modelId"].trim()
        : null;
    const rawThinking = rawDefaults["thinkingLevel"];
    const thinkingLevel: ModelThinkingLevel =
      typeof rawThinking === "string" && isThinkingLevel(rawThinking)
        ? rawThinking
        : DEFAULT_AI_DEFAULTS.thinkingLevel;
    const deviceId =
      typeof parsed["deviceId"] === "string" && parsed["deviceId"].trim().length > 0
        ? parsed["deviceId"].trim()
        : undefined;
    return {
      defaults: { providerId, modelId, thinkingLevel },
      deviceId,
      updatedAt: typeof parsed["updatedAt"] === "string" ? parsed["updatedAt"] : undefined,
    };
  } catch {
    return { defaults: { ...DEFAULT_AI_DEFAULTS } };
  }
}

function writeSettingsFile(dataDir: string, settings: AiSettingsFile): void {
  const filePath = resolveAiSettingsPath(dataDir);
  writePrivateFileAtomicSync(filePath, `${JSON.stringify(settings, null, 2)}\n`);
}

export function loadAiDefaults(dataDir: string): AiDefaultsConfig {
  return readSettingsFile(dataDir).defaults;
}

export interface UpdateAiDefaultsPatch {
  readonly providerId?: string | null;
  readonly modelId?: string | null;
  readonly thinkingLevel?: ModelThinkingLevel;
}

export function saveAiDefaults(
  dataDir: string,
  patch: UpdateAiDefaultsPatch,
  nowIso: string = new Date().toISOString(),
): AiDefaultsConfig {
  if (patch.thinkingLevel !== undefined && !isThinkingLevel(patch.thinkingLevel)) {
    throw new ValidationError(
      `thinkingLevel must be one of: ${THINKING_LEVEL_OPTIONS.join(", ")}.`,
    );
  }
  const filePath = resolveAiSettingsPath(dataDir);
  return withPrivateFileLockSync(filePath, () => {
    const existing = readSettingsFile(dataDir);
    const nextDefaults: AiDefaultsConfig = {
      providerId:
        patch.providerId === undefined
          ? existing.defaults.providerId
          : patch.providerId === null || patch.providerId.trim().length === 0
            ? null
            : patch.providerId.trim(),
      modelId:
        patch.modelId === undefined
          ? existing.defaults.modelId
          : patch.modelId === null || patch.modelId.trim().length === 0
            ? null
            : patch.modelId.trim(),
      thinkingLevel: patch.thinkingLevel ?? existing.defaults.thinkingLevel,
    };
    writeSettingsFile(dataDir, {
      ...existing,
      defaults: nextDefaults,
      updatedAt: nowIso,
    });
    return nextDefaults;
  });
}

export function getOrCreateInstallationDeviceId(
  dataDir: string,
  nowIso: string = new Date().toISOString(),
): string {
  const existing = readSettingsFile(dataDir);
  if (existing.deviceId !== undefined) {
    return existing.deviceId;
  }
  const filePath = resolveAiSettingsPath(dataDir);
  return withPrivateFileLockSync(filePath, () => {
    const latest = readSettingsFile(dataDir);
    if (latest.deviceId !== undefined) {
      return latest.deviceId;
    }
    const deviceId = randomUUID();
    writeSettingsFile(dataDir, {
      ...latest,
      deviceId,
      updatedAt: nowIso,
    });
    return deviceId;
  });
}
