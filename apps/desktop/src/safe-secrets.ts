import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isPlainRecord } from "./types.js";

export {
  DESKTOP_AUTH_ENC_FILENAME,
  type SafeStorageBackend,
  SafeStorageCredentialStore,
  type SyncSafeStorageAdapter,
  createSafeStorageCredentialStore,
} from "./safe-storage-credential-store.js";

export const DESKTOP_SECRETS_FILENAME = "desktop-secrets.enc.json";

export interface AsyncSafeStorageAdapter {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(plainText: string): Promise<Buffer>;
  decryptStringAsync(encrypted: Buffer): Promise<{
    readonly shouldReEncrypt: boolean;
    readonly result: string;
  }>;
}

export interface DesktopSafeSecretsStatus {
  readonly available: boolean;
  readonly filePath: string;
  readonly keyNames: readonly string[];
}

export interface DesktopSafeSecretsStore {
  getStatus(): Promise<DesktopSafeSecretsStatus>;
  setSecret(name: string, plainText: string): Promise<boolean>;
  getSecret(name: string): Promise<string | null>;
  deleteSecret(name: string): Promise<boolean>;
}

interface EncryptedSecretsEnvelope {
  readonly version: 1;
  readonly entries: Record<string, string>;
}

function readEnvelope(filePath: string): EncryptedSecretsEnvelope {
  if (!existsSync(filePath)) {
    return { version: 1, entries: {} };
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
    if (!isPlainRecord(parsed) || !isPlainRecord(parsed["entries"])) {
      return { version: 1, entries: {} };
    }
    const entries: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed["entries"])) {
      if (typeof val === "string" && val.length > 0) {
        entries[key] = val;
      }
    }
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: {} };
  }
}

function writeEnvelope(filePath: string, envelope: EncryptedSecretsEnvelope): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  writeFileSync(filePath, `${JSON.stringify(envelope, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  chmodSync(filePath, 0o600);
}

async function setSecretEntry(
  filePath: string,
  safeStorage: AsyncSafeStorageAdapter,
  name: string,
  plainText: string,
): Promise<boolean> {
  const key = name.trim();
  if (key.length === 0) {
    throw new Error("Secret name must not be empty.");
  }
  const available = await safeStorage.isAsyncEncryptionAvailable();
  if (!available) {
    return false;
  }
  const encrypted = await safeStorage.encryptStringAsync(plainText);
  const envelope = readEnvelope(filePath);
  envelope.entries[key] = encrypted.toString("base64");
  writeEnvelope(filePath, envelope);
  return true;
}

async function getSecretEntry(
  filePath: string,
  safeStorage: AsyncSafeStorageAdapter,
  name: string,
): Promise<string | null> {
  const key = name.trim();
  const envelope = readEnvelope(filePath);
  const encoded = envelope.entries[key];
  if (encoded === undefined) {
    return null;
  }
  const available = await safeStorage.isAsyncEncryptionAvailable();
  if (!available) {
    return null;
  }
  const decrypted = await safeStorage.decryptStringAsync(Buffer.from(encoded, "base64"));
  if (decrypted.shouldReEncrypt) {
    const reEncrypted = await safeStorage.encryptStringAsync(decrypted.result);
    envelope.entries[key] = reEncrypted.toString("base64");
    writeEnvelope(filePath, envelope);
  }
  return decrypted.result;
}

function deleteSecretEntry(filePath: string, name: string): boolean {
  const key = name.trim();
  const envelope = readEnvelope(filePath);
  if (!(key in envelope.entries)) {
    return false;
  }
  const nextEntries: Record<string, string> = {};
  for (const [entryKey, value] of Object.entries(envelope.entries)) {
    if (entryKey !== key) {
      nextEntries[entryKey] = value;
    }
  }
  writeEnvelope(filePath, { version: 1, entries: nextEntries });
  return true;
}

export function createDesktopSafeSecretsStore(options: {
  readonly dataDir: string;
  readonly safeStorage: AsyncSafeStorageAdapter;
}): DesktopSafeSecretsStore {
  const filePath = join(options.dataDir, DESKTOP_SECRETS_FILENAME);
  return {
    async getStatus(): Promise<DesktopSafeSecretsStatus> {
      const available = await options.safeStorage.isAsyncEncryptionAvailable();
      const envelope = readEnvelope(filePath);
      return {
        available,
        filePath,
        keyNames: Object.keys(envelope.entries).toSorted(),
      };
    },
    setSecret: (name, plainText) => setSecretEntry(filePath, options.safeStorage, name, plainText),
    getSecret: (name) => getSecretEntry(filePath, options.safeStorage, name),
    deleteSecret: (name) => Promise.resolve(deleteSecretEntry(filePath, name)),
  };
}
