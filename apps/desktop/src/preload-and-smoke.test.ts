import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { DesktopController } from "./desktop-controller.js";
import { runSmokeVerification } from "./main-smoke.js";

vi.mock("electron", () => ({
  contextBridge: undefined,
  ipcRenderer: undefined,
}));

import { createDesktopPreloadBridge } from "./preload.js";

function respondPreloadIpc(channel: string): Promise<unknown> {
  const responses: Record<string, unknown> = {
    "xguru:quick-capture:submit": {
      ok: true,
      target: "tomorrow_line",
      message: "Saved",
      tomorrowLinesCount: 2,
    },
    "xguru:quick-capture:context": {
      tomorrowLinesCount: 2,
      dailyReplyCount: 10,
      xApiEnabled: false,
      activeAuditionCount: 1,
    },
    "xguru:safe-secrets:status": {
      available: true,
      filePath: "/tmp/secrets.enc.json",
      keyNames: ["xapi"],
    },
  };
  return Promise.resolve(responses[channel] ?? { ok: true });
}

describe("Sandboxed preload bridge", () => {
  it("exposes a type-safe preload bridge with resilient IPC response parsing", async () => {
    const invoked: string[] = [];
    const bridge = createDesktopPreloadBridge((ch) => {
      invoked.push(ch);
      return respondPreloadIpc(ch);
    }, "darwin");

    expect(bridge.isDesktop).toBe(true);
    expect(
      await bridge.submitQuickCapture({ target: "tomorrow_line", line: "Test" }),
    ).toMatchObject({ ok: true });
    expect(await bridge.getQuickCaptureContext()).toMatchObject({ dailyReplyCount: 10 });
    expect(await bridge.getSafeSecretsStatus()).toMatchObject({ available: true });
    await bridge.closeQuickCapture();
    await bridge.navigate("/studio");
    expect(invoked).toContain("xguru:navigate");

    const malformed = createDesktopPreloadBridge(() => Promise.resolve("unexpected"), "darwin");
    expect((await malformed.submitQuickCapture({ target: "tomorrow_line", line: "x" })).ok).toBe(
      false,
    );
    expect((await malformed.getQuickCaptureContext()).dailyReplyCount).toBe(0);
    expect((await malformed.getSafeSecretsStatus()).available).toBe(false);
  });
});

function createFakeSmokeController(): DesktopController {
  return {
    start: vi.fn<DesktopController["start"]>(),
    navigate: vi.fn<DesktopController["navigate"]>(() => Promise.resolve()),
    focusMainWindow: vi.fn<DesktopController["focusMainWindow"]>(),
    openAskAgent: vi.fn<DesktopController["openAskAgent"]>(() => Promise.resolve()),
    toggleQuickCapture: vi.fn<DesktopController["toggleQuickCapture"]>(() => Promise.resolve()),
    verifyQuickCapturePreload: vi.fn<DesktopController["verifyQuickCapturePreload"]>(() =>
      Promise.resolve(true),
    ),
    closeQuickCapture: vi.fn<DesktopController["closeQuickCapture"]>(),
    startSprintBlock: vi.fn<DesktopController["startSprintBlock"]>(),
    stopSprintBlock: vi.fn<DesktopController["stopSprintBlock"]>(),
    tick: vi.fn<DesktopController["tick"]>(),
    getHudTitle: () => "0/80",
    getLiveState: () => null,
    getQuickCaptureContext: () => ({
      tomorrowLinesCount: 1,
      dailyReplyCount: 0,
      xApiEnabled: false,
      activeAuditionCount: 0,
    }),
    submitQuickCapture: vi.fn<DesktopController["submitQuickCapture"]>(() =>
      Promise.resolve({ ok: true, target: "tomorrow_line", message: "Saved" }),
    ),
    getSafeSecretsStatus: () =>
      Promise.resolve({ available: true, filePath: "/tmp/s", keyNames: [] }),
    stop: vi.fn<DesktopController["stop"]>(() => Promise.resolve()),
  };
}

interface SmokeFetchMockOptions {
  readonly oauthStreamBody?: string;
  readonly cancelResponse?: () => Promise<Response>;
}

function createSmokeFetchMock(options: SmokeFetchMockOptions = {}): typeof fetch {
  const oauthStreamBody = options.oauthStreamBody ?? 'event: prompt\ndata: {"type":"prompt"}\n\n';
  const cancelResponse =
    options.cancelResponse ??
    (() =>
      Promise.resolve(
        Response.json(
          { attempt: { attemptId: "smoke-attempt-1", status: "cancelled" } },
          { status: 200 },
        ),
      ));

  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith("/api/ai/providers")) {
      return Promise.resolve(Response.json({ providers: [{ id: "xai" }] }, { status: 200 }));
    }
    if (url.endsWith("/api/agent/skills")) {
      const skills = Array.from({ length: 10 }, (_, idx) => ({
        id: `xguru-skill-${String(idx)}`,
      }));
      return Promise.resolve(Response.json({ skills }, { status: 200 }));
    }
    if (url.endsWith("/api/ai/auth/start")) {
      return Promise.resolve(
        Response.json({ attempt: { attemptId: "smoke-attempt-1" } }, { status: 201 }),
      );
    }
    if (url.includes("/api/ai/auth/stream/smoke-attempt-1")) {
      return Promise.resolve(new Response(oauthStreamBody, { status: 200 }));
    }
    if (url.includes("/api/ai/auth/cancel/smoke-attempt-1")) {
      return cancelResponse();
    }
    return Promise.resolve(new Response("ok", { status: 200 }));
  });
}

async function withSmokeEnv<T>(
  options: SmokeFetchMockOptions,
  run: (reportPath: string) => Promise<T>,
): Promise<T> {
  const tempDir = mkdtempSync(join(tmpdir(), "xguru-smoke-unit-"));
  const reportPath = join(tempDir, "smoke.json");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createSmokeFetchMock(options);
  vi.stubEnv("XGURU_DESKTOP_SMOKE_REPORT", reportPath);
  try {
    return await run(reportPath);
  } finally {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("Electron smoke runner", () => {
  it("writes a JSON smoke report and gates report.ok on darwin shortcut registration", async () => {
    await withSmokeEnv({}, async (reportPath) => {
      const exitApp = vi.fn<(code: number) => void>();
      const fakeController = createFakeSmokeController();
      const report = await runSmokeVerification(
        fakeController,
        { serverUrl: "http://127.0.0.1:4444", port: 4444, shortcutRegistered: true },
        exitApp,
        "darwin",
      );
      expect(report).toMatchObject({
        ok: true,
        aiProvidersStatus: 200,
        aiProvidersCount: 1,
        agentSkillsStatus: 200,
        agentSkillsCount: 10,
        oauthLazyLoadOk: true,
        quickCapturePreloadVerified: true,
      });
      expect(exitApp).toHaveBeenCalledWith(0);
      expect(readFileSync(reportPath, "utf8")).toContain('"hudTitle": "0/80"');

      const failedShortcutExit = vi.fn<(code: number) => void>();
      const failedReport = await runSmokeVerification(
        fakeController,
        { serverUrl: "http://127.0.0.1:4444", port: 4444, shortcutRegistered: false },
        failedShortcutExit,
        "darwin",
      );
      expect(failedReport.ok).toBe(false);
      expect(failedShortcutExit).toHaveBeenCalledWith(1);
    });
  });
});

function runOAuthSmoke(options: SmokeFetchMockOptions) {
  return withSmokeEnv(options, async () => {
    const exitApp = vi.fn<(code: number) => void>();
    const report = await runSmokeVerification(
      createFakeSmokeController(),
      { serverUrl: "http://127.0.0.1:4444", port: 4444, shortcutRegistered: true },
      exitApp,
      "darwin",
    );
    return { report, exitApp };
  });
}

describe("Electron smoke runner OAuth check", () => {
  it("fails report.ok when pi-ai OAuth lazy module loading emits an error", async () => {
    const { report, exitApp } = await runOAuthSmoke({
      oauthStreamBody:
        'event: error\ndata: {"type":"error","message":"Cannot find module openai-codex.js"}\n\n',
    });
    expect(report.oauthLazyLoadOk).toBe(false);
    expect(report.ok).toBe(false);
    expect(exitApp).toHaveBeenCalledWith(1);
  });

  it.each([
    ["HTTP 500", () => Promise.resolve(Response.json({ error: "boom" }, { status: 500 }))],
    [
      "non-cancelled status",
      () =>
        Promise.resolve(
          Response.json(
            { attempt: { attemptId: "smoke-attempt-1", status: "pending" } },
            { status: 200 },
          ),
        ),
    ],
    ["network rejection", () => Promise.reject(new Error("network down"))],
  ])(
    "fails oauthLazyLoadOk and report.ok when /api/ai/auth/cancel fails (%s)",
    async (_, cancelResponse) => {
      const { report, exitApp } = await runOAuthSmoke({ cancelResponse });
      expect(report.oauthLazyLoadOk).toBe(false);
      expect(report.ok).toBe(false);
      expect(exitApp).toHaveBeenCalledWith(1);
    },
  );
});
