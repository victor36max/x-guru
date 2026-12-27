import { afterEach, describe, expect, it } from "vitest";
import {
  OAuthCallbackRegistry,
  doesCallbackAcceptUrl,
  hasDuplicateQueryParams,
} from "../ai/index.js";
import {
  createCancelOAuth,
  createDeviceCodeOAuth,
  createHangingOAuth,
  createManualOAuth,
  createOAuthTestHarness,
  createPkceOAuth,
  isCancelPromptReady,
  readAttemptId,
  registerOAuthMock,
  waitForAttemptState,
} from "./ai-oauth-fixtures.js";
import { jsonReq } from "./test-utils.js";

const harness = createOAuthTestHarness();

afterEach(() => {
  harness.cleanup();
});

describe("OAuth PKCE redirect & hardened callback", () => {
  it("completes PKCE redirect without token leakage and rejects invalid/duplicate/replayed callbacks", async () => {
    const rt = harness.createServer({ publicCallbackOrigin: "http://127.0.0.1:4321" });
    const state = "pkce-state-12345";
    registerOAuthMock(rt, "mock-pkce", createPkceOAuth(state));

    const attemptId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-pkce" })),
    );
    await waitForAttemptState(rt, attemptId, (snap) =>
      snap.notices.some((notice) => notice.type === "auth_url"),
    );

    const dupRes = await rt.app.request(
      `http://127.0.0.1:4321/api/auth/oauth/callback?state=${state}&code=a&code=b`,
    );
    expect(dupRes.status).toBe(400);
    expect(dupRes.headers.get("cache-control")).toBe("no-store");
    expect(dupRes.headers.get("referrer-policy")).toBe("no-referrer");
    expect(dupRes.headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    expect(
      (await rt.app.request("http://127.0.0.1:4321/api/auth/oauth/callback?code=x")).status,
    ).toBe(400);
    expect(
      (await rt.app.request("http://127.0.0.1:4321/api/auth/oauth/callback?state=bad")).status,
    ).toBe(400);
    expect(
      (await rt.app.request(`http://evil.example:4321/api/auth/oauth/callback?state=${state}`))
        .status,
    ).toBe(400);

    const okUrl = `http://127.0.0.1:4321/api/auth/oauth/callback?state=${state}&code=good-code`;
    expect((await rt.app.request(okUrl)).status).toBe(200);
    expect((await rt.app.request(okUrl)).status).toBe(409);

    await waitForAttemptState(rt, attemptId, (snap) => snap.status === "done");
    const sseText = await (await rt.app.request(`/api/ai/auth/stream/${attemptId}`)).text();
    expect(sseText).toContain("event: auth_url");
    expect(sseText).toContain("event: done");
    expect(sseText).not.toContain("secret-access");
    expect(await rt.ctx.getAi().credentialStore.read("mock-pkce")).toMatchObject({
      type: "oauth",
      access: "secret-access-good-code",
    });
  });
});

describe("OAuth callback matcher & registry guards", () => {
  it("validates redirect accepts rules, duplicate query helpers, and registry cleanup", () => {
    const loopback = new URL("http://127.0.0.1:4321/api/auth/oauth/callback");
    const httpsUrl = new URL("https://xguru.example.com/api/auth/oauth/callback");
    const remoteHttp = new URL("http://example.com:4321/api/auth/oauth/callback");

    expect(doesCallbackAcceptUrl({ type: "exact", uri: loopback.toString() }, loopback)).toBe(true);
    expect(
      doesCallbackAcceptUrl({ type: "exact", uri: "http://localhost:1455/cb" }, loopback),
    ).toBe(false);
    expect(
      doesCallbackAcceptUrl({ type: "loopback", path: "/api/auth/oauth/callback" }, loopback),
    ).toBe(true);
    expect(doesCallbackAcceptUrl({ type: "loopback", path: "/other" }, loopback)).toBe(false);
    expect(doesCallbackAcceptUrl({ type: "loopback" }, remoteHttp)).toBe(false);
    expect(doesCallbackAcceptUrl({ type: "any" }, httpsUrl)).toBe(true);
    expect(doesCallbackAcceptUrl({ type: "any" }, remoteHttp)).toBe(false);
    expect(hasDuplicateQueryParams(new URL("http://127.0.0.1:4321/cb"))).toBe(false);
    expect(hasDuplicateQueryParams(new URL("http://127.0.0.1:4321/cb?%ZZ=1"))).toBe(true);

    const reg = new OAuthCallbackRegistry();
    expect(reg.handleCallback("not-a-url").status).toBe(400);
    const ac = new AbortController();
    expect(
      reg.register(
        { accepts: { type: "loopback" }, state: "", signal: ac.signal },
        "http://127.0.0.1:4321",
      ),
    ).toBeUndefined();
    expect(
      reg.register(
        { accepts: { type: "loopback" }, state: "s1", signal: ac.signal },
        "http://127.0.0.1:4321",
      ),
    ).toBeDefined();
    expect(
      reg.register(
        { accepts: { type: "loopback" }, state: "s1", signal: ac.signal },
        "http://127.0.0.1:4321",
      ),
    ).toBeUndefined();
    reg.closeAll();
  });
});

describe("OAuth device-code & manual prompt flows", () => {
  it("streams device-code flow and answers select + manual_code prompts cleanly", async () => {
    const rt = harness.createServer();
    registerOAuthMock(rt, "mock-device", createDeviceCodeOAuth());
    const devId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-device" })),
    );
    const devText = await (await rt.app.request(`/api/ai/auth/stream/${devId}`)).text();
    expect(devText).toContain("XGURU-4242");
    expect(devText).toContain("event: done");
    expect(devText).not.toContain("dev-secret");

    registerOAuthMock(rt, "mock-manual", createManualOAuth());
    const manId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-manual" })),
    );
    await waitForAttemptState(rt, manId, (snap) => snap.pendingPrompt?.type === "select");
    expect(
      (await rt.app.request(jsonReq(`/api/ai/auth/answer/${manId}`, "POST", { value: "bad" })))
        .status,
    ).toBe(400);
    expect(
      (
        await rt.app.request(
          jsonReq(`/api/ai/auth/answer/${manId}`, "POST", { value: "copy_code" }),
        )
      ).status,
    ).toBe(200);
    await waitForAttemptState(rt, manId, (snap) => snap.pendingPrompt?.type === "manual_code");
    expect(
      (
        await rt.app.request(
          jsonReq(`/api/ai/auth/answer/${manId}`, "POST", { value: "pasted-999" }),
        )
      ).status,
    ).toBe(200);
    await waitForAttemptState(rt, manId, (snap) => snap.status === "done");
    expect(await rt.ctx.getAi().credentialStore.read("mock-manual")).toMatchObject({
      type: "oauth",
      access: "manual-pasted-999",
    });
  });
});

describe("OAuth cancel & secret prompt", () => {
  it("aborts pending prompts on cancel and validates unknown attempts", async () => {
    const rt = harness.createServer();
    expect(rt.ctx.getAi().resolveProviderId("openai-chatgpt")).toBe("openai");
    expect((await rt.app.request("/api/ai/auth/stream/missing")).status).toBe(404);
    expect((await rt.app.request("/api/ai/auth/cancel/missing", { method: "POST" })).status).toBe(
      400,
    );
    expect(
      (await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "unknown" })))
        .status,
    ).toBe(400);

    let aborted = false;
    registerOAuthMock(
      rt,
      "mock-cancel",
      createCancelOAuth(() => {
        aborted = true;
      }),
    );
    const cancelId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-cancel" })),
    );
    await waitForAttemptState(rt, cancelId, isCancelPromptReady);
    expect(await (await rt.app.request(`/api/ai/auth/stream/${cancelId}?once=1`)).text()).toContain(
      "event: info",
    );
    expect(
      (
        await rt.app.request(
          jsonReq(`/api/ai/auth/answer/${cancelId}`, "POST", { value: "x", promptId: "wrong" }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await rt.app.request(`/api/ai/auth/cancel/${cancelId}`, { method: "POST" })).status,
    ).toBe(200);
    expect(aborted).toBe(true);
  });
});

describe("OAuth attempt timeout", () => {
  it("aborts hanging attempts after attemptTimeoutMs and streams timeout error", async () => {
    const rt = harness.createServer({ attemptTimeoutMs: 70 });
    registerOAuthMock(rt, "mock-timeout", createHangingOAuth());
    const timeoutId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-timeout" })),
    );
    await waitForAttemptState(rt, timeoutId, (snap) => snap.status === "error");
    expect(await (await rt.app.request(`/api/ai/auth/stream/${timeoutId}`)).text()).toContain(
      "timed out",
    );
  });
});

function createProgressPkceOAuth(expectedState: string) {
  const basePkce = createPkceOAuth(expectedState);
  return {
    ...basePkce,
    async login(interaction: Parameters<typeof basePkce.login>[0]) {
      const cred = await basePkce.login(interaction);
      interaction.notify({ type: "progress", message: "Exchanging token..." });
      return cred;
    },
  };
}

function subscribeUntilTerminal(
  rt: ReturnType<typeof harness.createServer>,
  attemptId: string,
): { readonly events: string[]; readonly done: Promise<void>; readonly unsubscribe: () => void } {
  const events: string[] = [];
  let resolveDone: (() => void) | undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const sub = rt.ctx.getAi().subscribeAuthAttempt(attemptId, (evt) => {
    events.push(evt.type);
    if (evt.type === "done" || evt.type === "error") {
      resolveDone?.();
    }
  });
  return { events, done, unsubscribe: () => sub?.unsubscribe() };
}

describe("OAuth SSE listener isolation & trimmed state release", () => {
  it("isolates throwing/closed SSE listeners during notify & done and releases trimmed states", async () => {
    const rt = harness.createServer({ publicCallbackOrigin: "http://127.0.0.1:4321" });
    registerOAuthMock(rt, "mock-resilient", createProgressPkceOAuth("  padded-state-77  "));
    const attemptId = await readAttemptId(
      await rt.app.request(jsonReq("/api/ai/auth/start", "POST", { providerId: "mock-resilient" })),
    );
    await waitForAttemptState(rt, attemptId, (snap) =>
      snap.notices.some((notice) => notice.type === "auth_url"),
    );

    const badSub = rt.ctx.getAi().subscribeAuthAttempt(attemptId, () => {
      throw new Error("Simulated disconnected SSE controller");
    });
    const healthy = subscribeUntilTerminal(rt, attemptId);
    const sseResp = await rt.app.request(`/api/ai/auth/stream/${attemptId}`);
    expect(sseResp.status).toBe(200);
    await sseResp.body?.cancel();

    const cbUrl =
      "http://127.0.0.1:4321/api/auth/oauth/callback?state=padded-state-77&code=resilient-ok";
    expect((await rt.app.request(cbUrl)).status).toBe(200);
    await healthy.done;

    expect(healthy.events).toStrictEqual(["progress", "done"]);
    expect(rt.ctx.getAi().getAuthAttempt(attemptId)?.status).toBe("done");
    expect(await rt.ctx.getAi().credentialStore.read("mock-resilient")).toMatchObject({
      type: "oauth",
      access: "secret-access-resilient-ok",
    });
    expect((await rt.app.request(cbUrl)).status).toBe(400);

    badSub?.unsubscribe();
    healthy.unsubscribe();
  });
});
