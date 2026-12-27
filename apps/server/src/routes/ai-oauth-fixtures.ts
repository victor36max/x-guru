import { type OAuthAuth, createProvider } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServerRuntime } from "../app.js";
import { delayMs } from "./test-utils.js";

export function createOAuthTestHarness() {
  const cleanups: (() => void)[] = [];
  const createServer = (options?: {
    readonly attemptTimeoutMs?: number;
    readonly publicCallbackOrigin?: string;
  }) => {
    const dir = mkdtempSync(join(tmpdir(), "xguru-srv-oauth-"));
    const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
    const runtime = createServerRuntime({
      dbHandle,
      dataDir: dir,
      env: {},
      now: () => new Date("2026-12-27T10:00:00.000Z"),
      ssePollIntervalMs: 0,
      attemptTimeoutMs: options?.attemptTimeoutMs,
      publicCallbackOrigin: options?.publicCallbackOrigin,
    });
    cleanups.push(() => {
      runtime.close();
      dbHandle.close();
      rmSync(dir, { recursive: true, force: true });
    });
    return runtime;
  };
  return {
    createServer,
    cleanup: () => {
      while (cleanups.length > 0) {
        cleanups.pop()?.();
      }
    },
  };
}

export function registerOAuthMock(
  rt: ReturnType<ReturnType<typeof createOAuthTestHarness>["createServer"]>,
  id: string,
  oauth: OAuthAuth,
): void {
  rt.ctx.getAi().models.setProvider(
    createProvider({
      id,
      name: `Mock ${id}`,
      auth: { oauth },
      models: [],
      api: openAICompletionsApi(),
    }),
  );
}

export async function readAttemptId(response: Response): Promise<string> {
  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null || !("attempt" in payload)) {
    throw new Error("Missing attempt field");
  }
  const attempt = payload.attempt;
  if (
    typeof attempt !== "object" ||
    attempt === null ||
    !("attemptId" in attempt) ||
    typeof attempt.attemptId !== "string"
  ) {
    throw new Error("Missing attemptId");
  }
  return attempt.attemptId;
}

export function createPkceOAuth(expectedState: string): OAuthAuth {
  return {
    name: "Mock PKCE",
    isSubscription: true,
    async login(interaction) {
      const redirect = await interaction.catchRedirect?.({
        accepts: { type: "loopback" },
        state: expectedState,
        signal: interaction.signal,
      });
      if (redirect === undefined) {
        throw new Error("Expected server callback catcher");
      }
      interaction.notify({
        type: "auth_url",
        url: `https://auth.example.com/authorize?redirect_uri=${encodeURIComponent(redirect.uri)}&state=${expectedState}`,
      });
      const callbackUrl = await redirect.wait();
      const code = new URL(callbackUrl).searchParams.get("code") ?? "";
      return {
        type: "oauth",
        access: `secret-access-${code}`,
        refresh: "secret-refresh-token",
        expires: Date.now() + 3_600_000,
      };
    },
    refresh: (cred) => Promise.resolve(cred),
    toAuth: (cred) => Promise.resolve({ apiKey: cred.access }),
  };
}

export function createDeviceCodeOAuth(): OAuthAuth {
  return {
    name: "Mock Device",
    async login(interaction) {
      interaction.notify({
        type: "device_code",
        userCode: "XGURU-4242",
        verificationUri: "https://x.ai/device",
        intervalSeconds: 5,
      });
      interaction.notify({ type: "progress", message: "Polling..." });
      await delayMs(15);
      return { type: "oauth", access: "dev-secret", refresh: "r", expires: Date.now() + 60_000 };
    },
    refresh: (cred) => Promise.resolve(cred),
    toAuth: (cred) => Promise.resolve({ apiKey: cred.access }),
  };
}

export function createManualOAuth(): OAuthAuth {
  return {
    name: "Mock Manual",
    async login(interaction) {
      const method = await interaction.prompt({
        type: "select",
        message: "Select login method",
        options: [
          { id: "browser", label: "Browser" },
          { id: "copy_code", label: "Copy code" },
        ],
      });
      if (method !== "copy_code") {
        throw new Error("Expected copy_code");
      }
      const pasted = await interaction.prompt({ type: "manual_code", message: "Paste code" });
      return {
        type: "oauth",
        access: `manual-${pasted}`,
        refresh: "r",
        expires: Date.now() + 60_000,
      };
    },
    refresh: (cred) => Promise.resolve(cred),
    toAuth: (cred) => Promise.resolve({ apiKey: cred.access }),
  };
}

export function createCancelOAuth(onAbort: () => void): OAuthAuth {
  return {
    name: "Mock Cancel",
    async login(interaction) {
      interaction.notify({
        type: "info",
        message: "Info",
        links: [{ url: "https://example.com" }],
      });
      interaction.signal.addEventListener("abort", onAbort);
      await interaction.prompt({ type: "secret", message: "Secret" });
      return { type: "oauth", access: "x", refresh: "y", expires: 1 };
    },
    refresh: (cred) => Promise.resolve(cred),
    toAuth: (cred) => Promise.resolve({ apiKey: cred.access }),
  };
}

export type OAuthTestRuntime = ReturnType<
  ReturnType<typeof createOAuthTestHarness>["createServer"]
>;
export type OAuthAttemptSnap = NonNullable<
  ReturnType<ReturnType<OAuthTestRuntime["ctx"]["getAi"]>["getAuthAttempt"]>
>;

export async function waitForAttemptState(
  rt: OAuthTestRuntime,
  attemptId: string,
  predicate: (snapshot: OAuthAttemptSnap) => boolean,
): Promise<OAuthAttemptSnap> {
  let resolveWait: ((snapshot: OAuthAttemptSnap) => void) | undefined;
  const done = new Promise<OAuthAttemptSnap>((resolve) => {
    resolveWait = resolve;
  });
  const sub = rt.ctx.getAi().subscribeAuthAttempt(attemptId, () => {
    const snap = rt.ctx.getAi().getAuthAttempt(attemptId);
    if (snap !== undefined && predicate(snap)) {
      resolveWait?.(snap);
    }
  });
  if (sub === null) {
    throw new Error(`Missing OAuth attempt: ${attemptId}`);
  }
  if (predicate(sub.snapshot)) {
    sub.unsubscribe();
    return sub.snapshot;
  }
  try {
    return await done;
  } finally {
    sub.unsubscribe();
  }
}

export function isCancelPromptReady(snap: OAuthAttemptSnap): boolean {
  return (
    snap.pendingPrompt?.type === "secret" && snap.notices.some((notice) => notice.type === "info")
  );
}

export function createHangingOAuth(): OAuthAuth {
  return {
    name: "Mock Timeout",
    async login(interaction) {
      await new Promise((_res, rej) => {
        interaction.signal.addEventListener("abort", () => {
          rej(new Error("aborted"));
        });
      });
      return { type: "oauth", access: "x", refresh: "y", expires: 1 };
    },
    refresh: (cred) => Promise.resolve(cred),
    toAuth: (cred) => Promise.resolve({ apiKey: cred.access }),
  };
}
