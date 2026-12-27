import type {
  AuthOperationOptions,
  Credential,
  CredentialInfo,
  CredentialStore,
} from "@earendil-works/pi-ai";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { withPrivateFileLock, writePrivateFileAtomicSync } from "./atomic-file.js";

export const DEFAULT_AUTH_FILENAME = "auth.json";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidCredential(value: unknown): value is Credential {
  if (!isPlainRecord(value)) {
    return false;
  }
  if (value["type"] === "api_key") {
    const key = value["key"];
    const env = value["env"];
    const validKey = key === undefined || typeof key === "string";
    const validEnv = env === undefined || isPlainRecord(env);
    return validKey && validEnv;
  }
  if (value["type"] === "oauth") {
    return (
      typeof value["access"] === "string" &&
      typeof value["refresh"] === "string" &&
      typeof value["expires"] === "number" &&
      Number.isFinite(value["expires"])
    );
  }
  return false;
}

export function parseAuthFileRecord(raw: unknown): Record<string, Credential> {
  if (!isPlainRecord(raw)) {
    return {};
  }
  const result: Record<string, Credential> = {};
  for (const [providerId, entry] of Object.entries(raw)) {
    if (providerId.trim().length > 0 && isValidCredential(entry)) {
      result[providerId] = entry;
    }
  }
  return result;
}

function throwIfAborted(options?: AuthOperationOptions): void {
  if (options?.signal?.aborted === true) {
    throw new Error("Credential operation aborted");
  }
}

function readAuthFileSync(authPath: string): Record<string, Credential> {
  if (!existsSync(authPath)) {
    return {};
  }
  const content = readFileSync(authPath, "utf8").trim();
  if (content.length === 0) {
    return {};
  }
  return parseAuthFileRecord(JSON.parse(content));
}

function writeAuthFileAtomicSync(
  authPath: string,
  data: Readonly<Record<string, Credential>>,
): void {
  writePrivateFileAtomicSync(authPath, `${JSON.stringify(data, null, 2)}\n`);
}

/**
 * File-backed `CredentialStore` storing credentials in `<XGURU_DATA_DIR>/auth.json`
 * with `0o600` permissions and `proper-lockfile` cross-process locking around `modify()` and `delete()`.
 */
export class FileCredentialStore implements CredentialStore {
  public readonly filePath: string;

  public constructor(filePath: string) {
    this.filePath = filePath;
  }

  public static forDataDir(dataDir: string): FileCredentialStore {
    return new FileCredentialStore(join(dataDir, DEFAULT_AUTH_FILENAME));
  }

  private withFileLock<T>(fn: () => Promise<T>): Promise<T> {
    return withPrivateFileLock(this.filePath, fn, "{}\n");
  }

  public read(providerId: string, options?: AuthOperationOptions): Promise<Credential | undefined> {
    throwIfAborted(options);
    const records = readAuthFileSync(this.filePath);
    return Promise.resolve(records[providerId]);
  }

  public list(options?: AuthOperationOptions): Promise<readonly CredentialInfo[]> {
    throwIfAborted(options);
    const records = readAuthFileSync(this.filePath);
    return Promise.resolve(
      Object.entries(records).map(([providerId, cred]) => ({
        providerId,
        type: cred.type,
      })),
    );
  }

  public modify(
    providerId: string,
    fn: (current: Credential | undefined) => Promise<Credential | undefined>,
    options?: AuthOperationOptions,
  ): Promise<Credential | undefined> {
    throwIfAborted(options);
    return this.withFileLock(async () => {
      throwIfAborted(options);
      const records = readAuthFileSync(this.filePath);
      const current = records[providerId];
      const next = await fn(current);
      if (next === undefined) {
        return current;
      }
      records[providerId] = next;
      writeAuthFileAtomicSync(this.filePath, records);
      return next;
    });
  }

  public delete(providerId: string, options?: AuthOperationOptions): Promise<void> {
    throwIfAborted(options);
    return this.withFileLock(() => {
      throwIfAborted(options);
      const records = readAuthFileSync(this.filePath);
      if (providerId in records) {
        delete records[providerId];
        writeAuthFileAtomicSync(this.filePath, records);
      }
      return Promise.resolve();
    });
  }
}
