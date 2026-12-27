import { resolveDataDir } from "@x-guru/core/node";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export interface ResolveDesktopPathsOptions {
  readonly currentDir?: string;
  readonly resourcesPath?: string;
  readonly isPackaged?: boolean;
  readonly env?: Record<string, string | undefined>;
}

export interface DesktopResolvedPaths {
  readonly dataDir: string;
  readonly webDistDir: string;
  readonly migrationsFolder: string | undefined;
  readonly skillsDir: string | undefined;
  readonly preloadPath: string;
  readonly appDir: string;
}

function firstExistingPath(candidates: readonly string[]): string | undefined {
  for (const candidate of candidates) {
    if (candidate.length > 0 && existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function resolveEnvPath(env: Record<string, string | undefined>, key: string): string | undefined {
  const value = env[key]?.trim();
  return value !== undefined && value.length > 0 ? resolve(value) : undefined;
}

function resolveWebDistDir(
  env: Record<string, string | undefined>,
  currentDir: string,
  appDir: string,
  isPackaged: boolean,
  resourcesPath: string | undefined,
): string {
  const candidates: string[] = [];
  const envWebDist = resolveEnvPath(env, "XGURU_WEB_DIST_DIR");
  if (envWebDist !== undefined) {
    candidates.push(envWebDist);
  }
  if (isPackaged && resourcesPath !== undefined && resourcesPath.length > 0) {
    candidates.push(join(resourcesPath, "web-dist"));
  }
  candidates.push(
    resolve(appDir, "../web/dist"),
    resolve(currentDir, "../../web/dist"),
    resolve(appDir, "web-dist"),
  );
  return firstExistingPath(candidates) ?? candidates[0] ?? resolve(appDir, "../web/dist");
}

function resolveMigrationsDir(
  env: Record<string, string | undefined>,
  appDir: string,
  isPackaged: boolean,
  resourcesPath: string | undefined,
): string | undefined {
  const candidates: string[] = [];
  const envMigrations = resolveEnvPath(env, "XGURU_MIGRATIONS_DIR");
  if (envMigrations !== undefined) {
    candidates.push(envMigrations);
  }
  if (isPackaged && resourcesPath !== undefined && resourcesPath.length > 0) {
    candidates.push(join(resourcesPath, "migrations"));
  }
  candidates.push(
    resolve(appDir, "../../packages/core/src/db/migrations"),
    resolve(dirname(appDir), "../packages/core/src/db/migrations"),
  );
  return firstExistingPath(
    candidates.filter((dir) => existsSync(join(dir, "meta", "_journal.json"))),
  );
}

function hasRobotSkills(dir: string): boolean {
  if (!existsSync(dir)) {
    return false;
  }
  try {
    return readdirSync(dir, { withFileTypes: true }).some(
      (entry) =>
        entry.isDirectory() &&
        entry.name.startsWith("xguru-") &&
        existsSync(join(dir, entry.name, "SKILL.md")),
    );
  } catch {
    return false;
  }
}

function resolveSkillsDir(
  env: Record<string, string | undefined>,
  currentDir: string,
  appDir: string,
  isPackaged: boolean,
  resourcesPath: string | undefined,
): string | undefined {
  const candidates: string[] = [];
  const envSkills = resolveEnvPath(env, "XGURU_SKILLS_DIR");
  if (envSkills !== undefined) {
    candidates.push(envSkills);
  }
  if (isPackaged && resourcesPath !== undefined && resourcesPath.length > 0) {
    candidates.push(join(resourcesPath, "skills"));
  }
  candidates.push(
    resolve(appDir, "../../skills"),
    resolve(dirname(appDir), "../skills"),
    resolve(currentDir, "../../../skills"),
    resolve(appDir, "skills"),
  );
  return firstExistingPath(candidates.filter((dir) => hasRobotSkills(dir)));
}

export function resolveDesktopPaths(
  options: ResolveDesktopPathsOptions = {},
): DesktopResolvedPaths {
  const env = options.env ?? process.env;
  const currentDir = resolve(options.currentDir ?? import.meta.dirname);
  const appDir = resolve(currentDir, "..");
  const isPackaged = options.isPackaged ?? false;

  const preloadCandidates = [join(currentDir, "preload.cjs"), join(appDir, "dist", "preload.cjs")];
  const preloadPath = firstExistingPath(preloadCandidates) ?? join(currentDir, "preload.cjs");

  return {
    dataDir: resolveDataDir(env),
    webDistDir: resolveWebDistDir(env, currentDir, appDir, isPackaged, options.resourcesPath),
    migrationsFolder: resolveMigrationsDir(env, appDir, isPackaged, options.resourcesPath),
    skillsDir: resolveSkillsDir(env, currentDir, appDir, isPackaged, options.resourcesPath),
    preloadPath,
    appDir,
  };
}
