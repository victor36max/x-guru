import { writeFileSync } from "node:fs";
import type { DesktopController } from "./desktop-controller.js";
import { type DesktopWorkspaceRoute, isPlainRecord } from "./types.js";

export interface SmokeReport {
  readonly ok: boolean;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  readonly electronVersion: string | undefined;
  readonly port: number;
  readonly shortcutRegistered: boolean;
  readonly quickCapturePreloadVerified: boolean;
  readonly hudTitle: string;
  readonly routeStatuses: Readonly<Record<string, number>>;
  readonly aiProvidersStatus: number;
  readonly aiProvidersCount: number;
  readonly agentSkillsStatus: number;
  readonly agentSkillsCount: number;
  readonly oauthLazyLoadOk: boolean;
  readonly tomorrowResult: Awaited<ReturnType<DesktopController["submitQuickCapture"]>>;
  readonly storyResult: Awaited<ReturnType<DesktopController["submitQuickCapture"]>>;
  readonly safeSecretsAvailable: boolean;
}

const SMOKE_ROUTES: readonly DesktopWorkspaceRoute[] = ["/", "/studio", "/radar", "/vault", "/lab"];
const EXPECTED_MIN_SKILLS_COUNT = 10;
const OAUTH_POLL_MAX_CHECKS = 40;
const OAUTH_POLL_INTERVAL_MS = 50;

async function navigateSequentially(
  controller: DesktopController,
  routes: readonly DesktopWorkspaceRoute[],
  index = 0,
): Promise<void> {
  const route = routes[index];
  if (route === undefined) {
    return;
  }
  await controller.navigate(route);
  await navigateSequentially(controller, routes, index + 1);
}

async function verifyWorkspaceRoutes(
  controller: DesktopController,
  serverUrl: string,
): Promise<Record<string, number>> {
  const responses = await Promise.all(
    SMOKE_ROUTES.map(async (route) => {
      const res = await fetch(`${serverUrl}${route}`);
      return [route, res.status] as const;
    }),
  );
  await navigateSequentially(controller, SMOKE_ROUTES);
  return Object.fromEntries(responses);
}

async function readArrayCount(response: Response, field: string): Promise<number> {
  if (!response.ok) {
    return 0;
  }
  try {
    const parsed: unknown = await response.json();
    if (isPlainRecord(parsed) && Array.isArray(parsed[field])) {
      return parsed[field].length;
    }
    return 0;
  } catch {
    return 0;
  }
}

async function pollOAuthStream(
  serverUrl: string,
  attemptId: string,
  checksRemaining: number,
): Promise<boolean> {
  if (checksRemaining <= 0) {
    return false;
  }
  const streamRes = await fetch(`${serverUrl}/api/ai/auth/stream/${attemptId}?once=1`);
  if (!streamRes.ok) {
    return false;
  }
  const text = await streamRes.text();
  if (text.includes("event: error") || text.includes("Cannot find module")) {
    return false;
  }
  if (text.includes("event: prompt") || text.includes("event: auth_url")) {
    return true;
  }
  await new Promise<void>((resolveDelay) => {
    setTimeout(resolveDelay, OAUTH_POLL_INTERVAL_MS);
  });
  return pollOAuthStream(serverUrl, attemptId, checksRemaining - 1);
}

async function cancelOAuthAttempt(serverUrl: string, attemptId: string): Promise<boolean> {
  try {
    const cancelRes = await fetch(`${serverUrl}/api/ai/auth/cancel/${attemptId}`, {
      method: "POST",
    });
    if (!cancelRes.ok) {
      return false;
    }
    const parsed: unknown = await cancelRes.json();
    const attempt =
      isPlainRecord(parsed) && isPlainRecord(parsed["attempt"]) ? parsed["attempt"] : null;
    return attempt !== null && attempt["status"] === "cancelled";
  } catch {
    return false;
  }
}

async function verifyOAuthLazyLoader(serverUrl: string): Promise<boolean> {
  const startRes = await fetch(`${serverUrl}/api/ai/auth/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ providerId: "openai-codex", authType: "oauth" }),
  });
  if (startRes.status !== 201) {
    return false;
  }
  const parsed: unknown = await startRes.json();
  const attempt =
    isPlainRecord(parsed) && isPlainRecord(parsed["attempt"]) ? parsed["attempt"] : null;
  const attemptId =
    attempt !== null && typeof attempt["attemptId"] === "string" ? attempt["attemptId"] : null;
  if (attemptId === null) {
    return false;
  }

  let loadedOk = false;
  let cancelledOk = false;
  try {
    loadedOk = await pollOAuthStream(serverUrl, attemptId, OAUTH_POLL_MAX_CHECKS);
  } finally {
    cancelledOk = await cancelOAuthAttempt(serverUrl, attemptId);
  }
  return loadedOk && cancelledOk;
}

async function verifyPiAgentEndpoints(serverUrl: string): Promise<{
  readonly aiProvidersStatus: number;
  readonly aiProvidersCount: number;
  readonly agentSkillsStatus: number;
  readonly agentSkillsCount: number;
  readonly oauthLazyLoadOk: boolean;
}> {
  const [providersRes, skillsRes, oauthLazyLoadOk] = await Promise.all([
    fetch(`${serverUrl}/api/ai/providers`),
    fetch(`${serverUrl}/api/agent/skills`),
    verifyOAuthLazyLoader(serverUrl),
  ]);
  const [aiProvidersCount, agentSkillsCount] = await Promise.all([
    readArrayCount(providersRes, "providers"),
    readArrayCount(skillsRes, "skills"),
  ]);
  return {
    aiProvidersStatus: providersRes.status,
    aiProvidersCount,
    agentSkillsStatus: skillsRes.status,
    agentSkillsCount,
    oauthLazyLoadOk,
  };
}

async function runQuickCaptureSmoke(controller: DesktopController) {
  await controller.toggleQuickCapture();
  const quickCapturePreloadVerified = await controller.verifyQuickCapturePreload();
  const tomorrowResult = await controller.submitQuickCapture({
    target: "tomorrow_line",
    line: "Smoke test concrete line for tomorrow",
  });
  const storyResult = await controller.submitQuickCapture({
    target: "story_bank",
    title: "Electron 45 smoke test story",
    rawNote: "Verified live SQLite WAL inside Electron 45 on macOS arm64.",
    sharpDetail: "Zero ABI rebuilds with better-sqlite3 N-API prebuild",
    onlyIKnowFact: "Passed 5 workspaces + HUD + hotkey in one smoke run",
  });
  controller.closeQuickCapture();
  return { quickCapturePreloadVerified, tomorrowResult, storyResult };
}

function writeSmokeReport(report: SmokeReport): void {
  const reportPath = process.env["XGURU_DESKTOP_SMOKE_REPORT"];
  if (reportPath !== undefined && reportPath.length > 0) {
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    return;
  }
  console.log(JSON.stringify(report, null, 2));
}

function buildSmokeReport(params: {
  readonly platform: NodeJS.Platform;
  readonly port: number;
  readonly shortcutRegistered: boolean;
  readonly healthStatus: number;
  readonly routeStatuses: Readonly<Record<string, number>>;
  readonly piEndpoints: Awaited<ReturnType<typeof verifyPiAgentEndpoints>>;
  readonly quickCapture: Awaited<ReturnType<typeof runQuickCaptureSmoke>>;
  readonly hudTitle: string;
  readonly safeSecretsAvailable: boolean;
}): SmokeReport {
  const shortcutOk = params.platform !== "darwin" || params.shortcutRegistered;
  return {
    ok:
      params.healthStatus === 200 &&
      Object.values(params.routeStatuses).every((status) => status === 200) &&
      params.piEndpoints.aiProvidersStatus === 200 &&
      params.piEndpoints.aiProvidersCount > 0 &&
      params.piEndpoints.agentSkillsStatus === 200 &&
      params.piEndpoints.agentSkillsCount >= EXPECTED_MIN_SKILLS_COUNT &&
      params.piEndpoints.oauthLazyLoadOk &&
      shortcutOk &&
      params.quickCapture.quickCapturePreloadVerified &&
      params.quickCapture.tomorrowResult.ok &&
      params.quickCapture.storyResult.ok &&
      params.hudTitle.includes("/80"),
    platform: params.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    port: params.port,
    shortcutRegistered: params.shortcutRegistered,
    quickCapturePreloadVerified: params.quickCapture.quickCapturePreloadVerified,
    hudTitle: params.hudTitle,
    routeStatuses: params.routeStatuses,
    aiProvidersStatus: params.piEndpoints.aiProvidersStatus,
    aiProvidersCount: params.piEndpoints.aiProvidersCount,
    agentSkillsStatus: params.piEndpoints.agentSkillsStatus,
    agentSkillsCount: params.piEndpoints.agentSkillsCount,
    oauthLazyLoadOk: params.piEndpoints.oauthLazyLoadOk,
    tomorrowResult: params.quickCapture.tomorrowResult,
    storyResult: params.quickCapture.storyResult,
    safeSecretsAvailable: params.safeSecretsAvailable,
  };
}

export async function runSmokeVerification(
  controller: DesktopController,
  started: {
    readonly serverUrl: string;
    readonly port: number;
    readonly shortcutRegistered: boolean;
  },
  exitApp: (code: number) => void,
  platform: NodeJS.Platform = process.platform,
): Promise<SmokeReport> {
  const [routeStatuses, healthRes, piEndpoints] = await Promise.all([
    verifyWorkspaceRoutes(controller, started.serverUrl),
    fetch(`${started.serverUrl}/health`),
    verifyPiAgentEndpoints(started.serverUrl),
  ]);
  await controller.openAskAgent();
  const quickCapture = await runQuickCaptureSmoke(controller);
  const hudTitle = controller.getHudTitle();
  const safeSecrets = await controller.getSafeSecretsStatus();

  const report = buildSmokeReport({
    platform,
    port: started.port,
    shortcutRegistered: started.shortcutRegistered,
    healthStatus: healthRes.status,
    routeStatuses,
    piEndpoints,
    quickCapture,
    hudTitle,
    safeSecretsAvailable: safeSecrets.available,
  });

  writeSmokeReport(report);
  await controller.stop();
  exitApp(report.ok ? 0 : 1);
  return report;
}
