import type {
  QuickCaptureResult,
  QuickCaptureStoryPayload,
  QuickCaptureSubmitPayload,
  QuickCaptureTomorrowLinePayload,
} from "./types.js";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readServerError(payload: unknown, fallbackStatus: number): string {
  if (isPlainRecord(payload) && typeof payload["error"] === "string") {
    return payload["error"];
  }
  return `Local server returned HTTP ${String(fallbackStatus)}`;
}

async function submitTomorrowLine(
  baseUrl: string,
  payload: QuickCaptureTomorrowLinePayload,
  fetchFn: typeof fetch,
): Promise<QuickCaptureResult> {
  const line = payload.line.trim();
  if (line.length === 0) {
    return {
      ok: false,
      target: "tomorrow_line",
      message: "Write one concrete line before saving.",
    };
  }

  const response = await fetchFn(`${baseUrl}/api/today/tomorrow-lines`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ line }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      target: "tomorrow_line",
      message: readServerError(body, response.status),
    };
  }

  let count: number | undefined;
  if (isPlainRecord(body) && isPlainRecord(body["sprint"])) {
    const lines = body["sprint"]["tomorrowThreeLinesJson"];
    if (Array.isArray(lines)) {
      count = lines.length;
    }
  }

  return {
    ok: true,
    target: "tomorrow_line",
    tomorrowLinesCount: count,
    message:
      count === undefined
        ? "Saved to Tomorrow's 3 Lines."
        : `Saved to Tomorrow's 3 Lines (${String(count)}/3 today).`,
  };
}

async function submitStoryBank(
  baseUrl: string,
  payload: QuickCaptureStoryPayload,
  fetchFn: typeof fetch,
): Promise<QuickCaptureResult> {
  const title = payload.title.trim();
  const rawNote = payload.rawNote.trim();
  const sharpDetail = payload.sharpDetail.trim() || rawNote;
  const onlyIKnowFact = payload.onlyIKnowFact.trim() || rawNote;

  if (title.length === 0 || rawNote.length === 0) {
    return {
      ok: false,
      target: "story_bank",
      message: "Story Bank requires a title and raw note.",
    };
  }

  const response = await fetchFn(`${baseUrl}/api/vault/stories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, rawNote, sharpDetail, onlyIKnowFact }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      target: "story_bank",
      message: readServerError(body, response.status),
    };
  }

  const storyId =
    isPlainRecord(body) && isPlainRecord(body["story"]) && typeof body["story"]["id"] === "string"
      ? body["story"]["id"]
      : undefined;

  return {
    ok: true,
    target: "story_bank",
    storyId,
    message: "Saved directly to Story Bank.",
  };
}

/**
 * Persists floating quick-capture input straight into `Tomorrow's 3 Lines` or `Story Bank`
 * via the local Hono server (strictly zero passive Drafts graveyard).
 */
export function submitQuickCaptureToServer(
  baseUrl: string,
  payload: QuickCaptureSubmitPayload,
  fetchFn: typeof fetch = fetch,
): Promise<QuickCaptureResult> {
  const normalizedBase = baseUrl.replace(/\/+$/u, "");
  if (payload.target === "tomorrow_line") {
    return submitTomorrowLine(normalizedBase, payload, fetchFn);
  }
  return submitStoryBank(normalizedBase, payload, fetchFn);
}

export function isQuickCapturePayload(raw: unknown): raw is QuickCaptureSubmitPayload {
  if (!isPlainRecord(raw)) {
    return false;
  }
  const target = raw["target"];
  if (target === "tomorrow_line") {
    return typeof raw["line"] === "string";
  }
  if (target === "story_bank") {
    return (
      typeof raw["title"] === "string" &&
      typeof raw["rawNote"] === "string" &&
      typeof raw["sharpDetail"] === "string" &&
      typeof raw["onlyIKnowFact"] === "string"
    );
  }
  return false;
}
