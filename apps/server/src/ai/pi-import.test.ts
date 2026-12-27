import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  FileCredentialStore,
  executePiImport,
  loadModelsJsonFile,
  previewPiImport,
} from "./index.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function seedPiAgentFixture(piAgentDir: string): void {
  writeFileSync(
    join(piAgentDir, "auth.json"),
    JSON.stringify({
      anthropic: {
        type: "oauth",
        access: "super-secret-access-token",
        refresh: "super-secret-refresh-token",
        expires: 1_900_000_000_000,
      },
      openai: { type: "api_key", key: "sk-super-secret-openai-key" },
    }),
  );
  writeFileSync(
    join(piAgentDir, "models.json"),
    `{
      // Local model from Pi
      "providers": {
        "lmstudio": {
          "name": "LM Studio",
          "baseUrl": "http://127.0.0.1:1234/v1",
          "api": "openai-completions",
          "models": [{ "id": "llama-3.2", "reasoning": false }]
        }
      }
    }`,
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Explicit Pi import (~/.pi/agent)", () => {
  it("disables Pi import automatically in temporary test directories", async () => {
    const dataDir = makeTempDir("xguru-pi-disabled-");
    const store = FileCredentialStore.forDataDir(dataDir);
    const preview = await previewPiImport({ dataDir, credentialStore: store, env: {} });
    expect(preview.available).toBe(false);
    expect(preview.disabledReason).toContain("temporary test directory");
    await expect(executePiImport({ dataDir, credentialStore: store, env: {} })).rejects.toThrow(
      /temporary test directory/u,
    );
  });

  it("previews without leaking secrets and imports/skips cleanly when explicitPiAgentDir is provided", async () => {
    const dataDir = makeTempDir("xguru-pi-target-");
    const piAgentDir = makeTempDir("xguru-pi-source-");
    const store = FileCredentialStore.forDataDir(dataDir);
    seedPiAgentFixture(piAgentDir);

    const opts = { dataDir, credentialStore: store, explicitPiAgentDir: piAgentDir };
    const preview = await previewPiImport(opts);
    expect(preview).toMatchObject({
      available: true,
      hasAuthFile: true,
      hasModelsFile: true,
      credentials: [
        { providerId: "anthropic", type: "oauth", alreadyExists: false },
        { providerId: "openai", type: "api_key", alreadyExists: false },
      ],
      customProviders: [
        { providerId: "lmstudio", api: "openai-completions", modelCount: 1, alreadyExists: false },
      ],
    });
    expect(JSON.stringify(preview)).not.toContain("super-secret");

    expect(await executePiImport(opts, { overwrite: false })).toStrictEqual({
      importedCredentials: ["anthropic", "openai"],
      skippedCredentials: [],
      importedCustomProviders: ["lmstudio"],
      skippedCustomProviders: [],
    });
    expect(await executePiImport(opts, { overwrite: false })).toStrictEqual({
      importedCredentials: [],
      skippedCredentials: ["anthropic", "openai"],
      importedCustomProviders: [],
      skippedCustomProviders: ["lmstudio"],
    });
    expect(readFileSync(store.filePath, "utf8")).toContain("super-secret-access-token");
    expect(loadModelsJsonFile(dataDir).providers["lmstudio"]?.name).toBe("LM Studio");
  });
});
