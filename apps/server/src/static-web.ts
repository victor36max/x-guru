import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import type { Hono } from "hono";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export function getStaticContentType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

function isRegularFile(filePath: string): boolean {
  try {
    return existsSync(filePath) && statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function isWithinRoot(rootDir: string, candidatePath: string): boolean {
  return candidatePath === rootDir || candidatePath.startsWith(`${rootDir}${sep}`);
}

function isContainedRealFile(rootDir: string, candidatePath: string): boolean {
  if (!isRegularFile(candidatePath)) {
    return false;
  }
  try {
    const realRoot = realpathSync(rootDir);
    const realCandidate = realpathSync(candidatePath);
    return isWithinRoot(realRoot, realCandidate);
  } catch {
    return false;
  }
}

/**
 * Resolves a request pathname to a safe file inside `webDistDir`, falling back
 * to `index.html` for client-side SPA routes while never intercepting `/api` or `/health`.
 */
export function resolveStaticAssetPath(webDistDir: string, requestPathname: string): string | null {
  if (
    requestPathname === "/api" ||
    requestPathname.startsWith("/api/") ||
    requestPathname === "/health"
  ) {
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(requestPathname);
  } catch {
    return null;
  }

  if (decodedPathname.includes("\0")) {
    return null;
  }

  const rootDir = resolve(webDistDir);
  const relative = decodedPathname.replace(/^\/+/u, "");
  const indexPath = join(rootDir, "index.html");

  if (relative.length === 0) {
    return isContainedRealFile(rootDir, indexPath) ? indexPath : null;
  }

  const candidate = resolve(rootDir, relative);
  if (!isWithinRoot(rootDir, candidate)) {
    return null;
  }

  if (isContainedRealFile(rootDir, candidate)) {
    return candidate;
  }

  // Only fall back to SPA index.html for extensionless routes (e.g. /studio, /radar, /vault, /lab).
  if (extname(relative).length === 0 && isContainedRealFile(rootDir, indexPath)) {
    return indexPath;
  }

  return null;
}

export function attachStaticWebRoutes<TApp extends Hono>(app: TApp, webDistDir: string): TApp {
  const rootDir = resolve(webDistDir);
  if (!existsSync(rootDir)) {
    return app;
  }

  const indexPath = join(rootDir, "index.html");
  app.get("*", (c) => {
    const url = new URL(c.req.url);
    const assetPath = resolveStaticAssetPath(rootDir, url.pathname);
    if (assetPath === null) {
      return c.text("Not Found", 404);
    }

    const body = readFileSync(assetPath);
    const contentType = getStaticContentType(assetPath);
    const isImmutableAsset = url.pathname.startsWith("/assets/") && assetPath !== indexPath;
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": isImmutableAsset ? "public, max-age=31536000, immutable" : "no-cache",
      },
    });
  });

  return app;
}
