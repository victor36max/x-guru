import {
  type AuthOperationOptions,
  type Credential,
  type CredentialInfo,
  type CredentialStore,
  FileCredentialStore,
  isValidCredential,
  withPrivateFileLock,
  writePrivateFileAtomicSync,
} from "@x-guru/server/ai";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { AsyncSafeStorageAdapter } from "./safe-secrets.js";
import { isPlainRecord } from "./types.js";

export const DESKTOP_AUTH_ENC_FILENAME = "auth.enc.json";

const EMPTY_ENVELOPE_JSON = '{\n  "version": 1,\n  "entries": {}\n}\n';

export interface SyncSafeStorageAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export type SafeStorageBackend = AsyncSafeStorageAdapter | SyncSafeStorageAdapter;

interface EncryptedCredentialEntry {
  readonly type: Credential["type"];
  readonly ciphertext: string;
}

interface EncryptedAuthEnvelope {
  readonly version: 1;
  readonly entries: Record<string, EncryptedCredentialEntry>;
}

function isAsyncBackend(backend: SafeStorageBackend): backend is AsyncSafeStorageAdapter {
  return "isAsyncEncryptionAvailable" in backend;
}

function normalizeSafeStorageBackend(backend: SafeStorageBackend): AsyncSafeStorageAdapter {
  if (isAsyncBackend(backend)) {
    return backend;
  }
  return {
    isAsyncEncryptionAvailable: () => Promise.resolve(backend.isEncryptionAvailable()),
    encryptStringAsync: (plainText) => Promise.resolve(backend.encryptString(plainText)),
    decryptStringAsync: (encrypted) =>
      Promise.resolve({
        shouldReEncrypt: false,
        result: backend.decryptString(encrypted),
      }),
  };
}

function throwIfAborted(options?: AuthOperationOptions): void {
  if (options?.signal?.aborted === true) {
    throw new Error("Credential operation aborted");
  }
}

function readAuthEnvelopeSync(filePath: string): EncryptedAuthEnvelope {
  if (!existsSync(filePath)) {
    return { version: 1, entries: {} };
  }
  try {
    const content = readFileSync(filePath, "utf8").trim();
    if (content.length === 0) {
      return { version: 1, entries: {} };
    }
    const parsed: unknown = JSON.parse(content);
    if (!isPlainRecord(parsed) || !isPlainRecord(parsed["entries"])) {
      return { version: 1, entries: {} };
    }
    const entries: Record<string, EncryptedCredentialEntry> = {};
    for (const [providerId, rawEntry] of Object.entries(parsed["entries"])) {
      if (
        providerId.trim().length > 0 &&
        isPlainRecord(rawEntry) &&
        (rawEntry["type"] === "api_key" || rawEntry["type"] === "oauth") &&
        typeof rawEntry["ciphertext"] === "string" &&
        rawEntry["ciphertext"].length > 0
      ) {
        entries[providerId] = {
          type: rawEntry["type"],
          ciphertext: rawEntry["ciphertext"],
        };
      }
    }
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: {} };
  }
}

function writeAuthEnvelopeAtomicSync(filePath: string, envelope: EncryptedAuthEnvelope): void {
  writePrivateFileAtomicSync(filePath, `${JSON.stringify(envelope, null, 2)}\n`);
}

async function decryptCredentialEntry(
  safeStorage: AsyncSafeStorageAdapter,
  entry: EncryptedCredentialEntry,
): Promise<{ readonly credential: Credential; readonly shouldReEncrypt: boolean } | null> {
  try {
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(entry.ciphertext, "base64"));
    const parsed: unknown = JSON.parse(decrypted.result);
    if (!isValidCredential(parsed)) {
      return null;
    }
    return { credential: parsed, shouldReEncrypt: decrypted.shouldReEncrypt };
  } catch {
    return null;
  }
}

/**
 * macOS Keychain-backed `CredentialStore` using Electron `safeStorage`,
 * persisting encrypted credentials to `<XGURU_DATA_DIR>/auth.enc.json` (`0o600`)
 * with `proper-lockfile` cross-process locking around `modify()` and `delete()`.
 * Falls back transparently to `FileCredentialStore` when Keychain encryption is unavailable.
 */
export class SafeStorageCredentialStore implements CredentialStore {
  public readonly filePath: string;
  public readonly fallbackStore: CredentialStore;
  private readonly safeStorage: AsyncSafeStorageAdapter;

  public constructor(options: {
    readonly dataDir: string;
    readonly safeStorage: SafeStorageBackend;
    readonly fallbackStore?: CredentialStore;
  }) {
    this.filePath = join(options.dataDir, DESKTOP_AUTH_ENC_FILENAME);
    this.safeStorage = normalizeSafeStorageBackend(options.safeStorage);
    this.fallbackStore = options.fallbackStore ?? FileCredentialStore.forDataDir(options.dataDir);
  }

  private withFileLock<T>(fn: () => Promise<T>): Promise<T> {
    return withPrivateFileLock(this.filePath, fn, EMPTY_ENVELOPE_JSON);
  }

  private async reEncryptEntryIfUnchanged(
    providerId: string,
    previousCiphertext: string,
    credential: Credential,
  ): Promise<void> {
    await this.withFileLock(async () => {
      const envelope = readAuthEnvelopeSync(this.filePath);
      if (envelope.entries[providerId]?.ciphertext !== previousCiphertext) {
        return;
      }
      const encrypted = await this.safeStorage.encryptStringAsync(JSON.stringify(credential));
      envelope.entries[providerId] = {
        type: credential.type,
        ciphertext: encrypted.toString("base64"),
      };
      writeAuthEnvelopeAtomicSync(this.filePath, envelope);
    });
  }

  public async read(
    providerId: string,
    options?: AuthOperationOptions,
  ): Promise<Credential | undefined> {
    throwIfAborted(options);
    if (!(await this.safeStorage.isAsyncEncryptionAvailable())) {
      return this.fallbackStore.read(providerId, options);
    }
    const envelope = readAuthEnvelopeSync(this.filePath);
    const entry = envelope.entries[providerId];
    if (entry === undefined) {
      return undefined;
    }
    const decrypted = await decryptCredentialEntry(this.safeStorage, entry);
    if (decrypted === null) {
      return undefined;
    }
    if (decrypted.shouldReEncrypt) {
      await this.reEncryptEntryIfUnchanged(providerId, entry.ciphertext, decrypted.credential);
    }
    return decrypted.credential;
  }

  public async list(options?: AuthOperationOptions): Promise<readonly CredentialInfo[]> {
    throwIfAborted(options);
    if (!(await this.safeStorage.isAsyncEncryptionAvailable())) {
      return this.fallbackStore.list(options);
    }
    const envelope = readAuthEnvelopeSync(this.filePath);
    return Object.entries(envelope.entries).map(([providerId, entry]) => ({
      providerId,
      type: entry.type,
    }));
  }

  public async modify(
    providerId: string,
    fn: (current: Credential | undefined) => Promise<Credential | undefined>,
    options?: AuthOperationOptions,
  ): Promise<Credential | undefined> {
    throwIfAborted(options);
    if (!(await this.safeStorage.isAsyncEncryptionAvailable())) {
      return this.fallbackStore.modify(providerId, fn, options);
    }
    return this.withFileLock(async () => {
      throwIfAborted(options);
      const envelope = readAuthEnvelopeSync(this.filePath);
      const existingEntry = envelope.entries[providerId];
      const current =
        existingEntry === undefined
          ? undefined
          : (await decryptCredentialEntry(this.safeStorage, existingEntry))?.credential;
      const next = await fn(current);
      if (next === undefined) {
        return current;
      }
      const encrypted = await this.safeStorage.encryptStringAsync(JSON.stringify(next));
      envelope.entries[providerId] = {
        type: next.type,
        ciphertext: encrypted.toString("base64"),
      };
      writeAuthEnvelopeAtomicSync(this.filePath, envelope);
      return next;
    });
  }

  public async delete(providerId: string, options?: AuthOperationOptions): Promise<void> {
    throwIfAborted(options);
    if (!(await this.safeStorage.isAsyncEncryptionAvailable())) {
      await this.fallbackStore.delete(providerId, options);
      return;
    }
    await this.withFileLock(() => {
      throwIfAborted(options);
      const envelope = readAuthEnvelopeSync(this.filePath);
      if (providerId in envelope.entries) {
        const nextEntries: Record<string, EncryptedCredentialEntry> = {};
        for (const [key, value] of Object.entries(envelope.entries)) {
          if (key !== providerId) {
            nextEntries[key] = value;
          }
        }
        writeAuthEnvelopeAtomicSync(this.filePath, { version: 1, entries: nextEntries });
      }
      return Promise.resolve();
    });
  }
}

export function createSafeStorageCredentialStore(options: {
  readonly dataDir: string;
  readonly safeStorage: SafeStorageBackend;
  readonly fallbackStore?: CredentialStore;
}): SafeStorageCredentialStore {
  return new SafeStorageCredentialStore(options);
}
