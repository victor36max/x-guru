import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const SEMVER_RELEASE_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;

/** @param {string | undefined} value @returns {boolean} */
export function isNonEmpty(value) {
  return value !== undefined && value.trim().length > 0;
}

/** @param {readonly string[]} argv @param {string} flag @returns {string | null} */
export function readCliFlagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index === -1 || index + 1 >= argv.length ? null : (argv[index + 1] ?? null);
}

/** @param {string | null | undefined} raw @param {string} fallback @returns {string} */
export function normalizeReleaseVersion(raw, fallback) {
  const candidate = raw !== null && isNonEmpty(raw) ? (raw ?? "").trim() : fallback.trim();
  const normalized = candidate.replace(/^[vV]/u, "");
  if (!SEMVER_RELEASE_PATTERN.test(normalized)) {
    throw new Error(
      `Invalid release version "${candidate}". Expected semver like "0.1.0" or "v0.1.0-rc.1".`,
    );
  }
  return normalized;
}

/** @param {string} filePath @returns {Record<string, unknown>} */
export function readJsonObject(filePath) {
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError(`Expected JSON object at ${filePath}`);
  }
  /** @type {Record<string, unknown>} */
  const record = {};
  for (const [key, value] of Object.entries(parsed)) {
    record[key] = value;
  }
  return record;
}

/** @param {Record<string, unknown>} pkg @returns {Record<string, string>} */
export function readStringDependencies(pkg) {
  const raw = pkg["dependencies"];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  /** @type {Record<string, string>} */
  const deps = {};
  for (const [name, version] of Object.entries(raw)) {
    if (typeof version === "string") {
      deps[name] = version;
    }
  }
  return deps;
}

/** @param {string} filePath @param {unknown} data */
export function writeJson(filePath, data) {
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

/** @param {string} filePath @returns {string} */
export function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

/**
 * @template T
 * @param {readonly T[]} items @param {(item: T) => string} getKey @returns {T[]}
 */
export function sortByKey(items, getKey) {
  /** @type {T[]} */
  const sorted = [];
  for (const item of items) {
    const key = getKey(item);
    let idx = 0;
    while (idx < sorted.length) {
      const existing = sorted[idx];
      if (existing !== undefined && getKey(existing).localeCompare(key, "en") > 0) {
        break;
      }
      idx += 1;
    }
    sorted.splice(idx, 0, item);
  }
  return sorted;
}

/** @param {readonly { readonly filename: string; readonly sha256: string }[]} entries @returns {string} */
export function formatSha256Sums(entries) {
  const sorted = sortByKey(entries, (entry) => entry.filename);
  return `${sorted.map((entry) => `${entry.sha256}  ${entry.filename}`).join("\n")}\n`;
}

/**
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{
 *   readonly mode: "unsigned" | "signed" | "signed_and_notarized";
 *   readonly extraBuilderArgs: readonly string[];
 *   readonly envOverrides: Readonly<Record<string, string | null>>;
 *   readonly summary: string;
 * }}
 */
export function resolveMacSigningPlan(env) {
  const hasSigning = isNonEmpty(env["CSC_LINK"]) && isNonEmpty(env["CSC_KEY_PASSWORD"]);
  const hasNotarize =
    isNonEmpty(env["APPLE_ID"]) &&
    isNonEmpty(env["APPLE_APP_SPECIFIC_PASSWORD"]) &&
    isNonEmpty(env["APPLE_TEAM_ID"]);

  if (hasSigning && hasNotarize) {
    return {
      mode: "signed_and_notarized",
      extraBuilderArgs: [],
      envOverrides: { CSC_IDENTITY_AUTO_DISCOVERY: "true" },
      summary: "signed + notarized (CSC_LINK and Apple notarization secrets detected)",
    };
  }
  if (hasSigning) {
    return {
      mode: "signed",
      extraBuilderArgs: ["-c.mac.notarize=false"],
      envOverrides: {
        CSC_IDENTITY_AUTO_DISCOVERY: "true",
        APPLE_ID: null,
        APPLE_APP_SPECIFIC_PASSWORD: null,
        APPLE_TEAM_ID: null,
      },
      summary: "signed only (CSC_LINK detected; Apple notarization secrets absent or incomplete)",
    };
  }
  return {
    mode: "unsigned",
    extraBuilderArgs: [
      "-c.mac.identity=null",
      "-c.mac.hardenedRuntime=false",
      "-c.mac.notarize=false",
    ],
    envOverrides: {
      CSC_IDENTITY_AUTO_DISCOVERY: "false",
      CSC_LINK: null,
      CSC_KEY_PASSWORD: null,
      CSC_NAME: null,
      APPLE_ID: null,
      APPLE_APP_SPECIFIC_PASSWORD: null,
      APPLE_TEAM_ID: null,
    },
    summary: "unsigned (CSC_LINK / CSC_KEY_PASSWORD not configured)",
  };
}

/** @param {Readonly<Record<string, string | undefined>>} baseEnv @param {Readonly<Record<string, string | null>>} overrides @returns {Record<string, string>} */
export function applyEnvOverrides(baseEnv, overrides) {
  /** @type {Record<string, string>} */
  const result = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null) {
      delete result[key];
    } else {
      result[key] = value;
    }
  }
  return result;
}

/** @param {import("node:child_process").ChildProcessWithoutNullStreams} child @returns {() => Promise<void>} */
function createChildStopper(child) {
  return () =>
    new Promise((resolveStop) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolveStop();
        return;
      }
      const killTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill("SIGKILL");
        }
      }, 3000);
      killTimer.unref();
      child.once("exit", () => {
        clearTimeout(killTimer);
        resolveStop();
      });
      child.kill("SIGTERM");
    });
}

/** @param {import("node:child_process").ChildProcessWithoutNullStreams} child @param {"stdout" | "stderr"} stream @param {RegExp} pattern @param {(match: RegExpMatchArray) => void} onMatch */
function watchChildStream(child, stream, pattern, onMatch) {
  const otherStream = stream === "stdout" ? "stderr" : "stdout";
  let streamBuffer = "";
  let combinedBuffer = "";
  /** @param {Buffer} chunk */
  const onStreamData = (chunk) => {
    const text = chunk.toString("utf8");
    streamBuffer += text;
    combinedBuffer += text;
    const match = streamBuffer.match(pattern);
    if (match !== null) {
      onMatch(match);
    }
  };
  /** @param {Buffer} chunk */
  const onOtherData = (chunk) => {
    combinedBuffer += chunk.toString("utf8");
  };
  child[stream].on("data", onStreamData);
  child[otherStream].on("data", onOtherData);
  return {
    getCombined: () => combinedBuffer,
    detach: () => {
      child[stream].off("data", onStreamData);
      child[otherStream].off("data", onOtherData);
    },
  };
}

/** @param {import("node:child_process").ChildProcessWithoutNullStreams} child @param {"stdout" | "stderr"} stream @param {RegExp} pattern @param {string} label @returns {Promise<RegExpMatchArray>} */
function waitForChildPattern(child, stream, pattern, label) {
  return new Promise((resolvePromise, rejectPromise) => {
    let settled = false;
    /** @param {() => void} fn */
    const finish = (fn) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      watcher.detach();
      fn();
    };
    const watcher = watchChildStream(child, stream, pattern, (match) => {
      finish(() => {
        resolvePromise(match);
      });
    });
    const timer = setTimeout(() => {
      finish(() => {
        child.kill("SIGKILL");
        rejectPromise(new Error(`Timed out waiting for ${label}\n${watcher.getCombined()}`));
      });
    }, 15_000);
    timer.unref();
    child.once("error", (err) => {
      finish(() => {
        rejectPromise(err);
      });
    });
    child.once("exit", (code) => {
      finish(() => {
        rejectPromise(new Error(`Exited (${String(code)}):\n${watcher.getCombined()}`));
      });
    });
  });
}

/**
 * @param {string} cmd
 * @param {readonly string[]} args
 * @param {{ readonly cwd: string; readonly env: Record<string, string | undefined>; readonly stream: "stdout" | "stderr"; readonly pattern: RegExp }} opts
 * @returns {Promise<{ readonly match: RegExpMatchArray; readonly stop: () => Promise<void> }>}
 */
export async function spawnAndWaitForLine(cmd, args, opts) {
  const child = spawn(cmd, [...args], {
    cwd: opts.cwd,
    env: opts.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stop = createChildStopper(child);
  const match = await waitForChildPattern(child, opts.stream, opts.pattern, cmd);
  return { match, stop };
}
