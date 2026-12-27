export type NicheSearchMode = "moving_trains" | "winning_shapes";

export const WINNING_SHAPES_DEFAULT_MIN_FAVES = 1_000;

export interface BuildNicheSearchQueryOptions {
  readonly mode?: NicheSearchMode;
  readonly minFaves?: number;
}

export interface BuiltNicheSearchQuery {
  readonly mode: NicheSearchMode;
  readonly minFaves: number | null;
  readonly xQuery: string;
}

export function buildNicheSearchQuery(
  rawQuery: string,
  options: BuildNicheSearchQueryOptions = {},
): BuiltNicheSearchQuery {
  const mode: NicheSearchMode = options.mode ?? "moving_trains";
  const trimmed = rawQuery.trim();
  const resolvedMinFaves =
    options.minFaves !== undefined && Number.isFinite(options.minFaves) && options.minFaves > 0
      ? Math.floor(options.minFaves)
      : mode === "winning_shapes"
        ? WINNING_SHAPES_DEFAULT_MIN_FAVES
        : null;

  const parts: string[] = [];
  if (trimmed.length > 0) {
    parts.push(trimmed);
  }
  if (resolvedMinFaves !== null && !/\bmin_faves:\d+\b/iu.test(trimmed)) {
    parts.push(`min_faves:${String(resolvedMinFaves)}`);
  }
  if (!/-is:retweet\b/iu.test(trimmed)) {
    parts.push("-is:retweet");
  }
  if (!/-is:reply\b/iu.test(trimmed)) {
    parts.push("-is:reply");
  }

  return {
    mode,
    minFaves: resolvedMinFaves,
    xQuery: parts.join(" ").trim(),
  };
}

export function buildMovingTrainsPlanEndpoint(
  rawQuery: string,
  maxResults: number,
  options: BuildNicheSearchQueryOptions = {},
): string {
  const built = buildNicheSearchQuery(rawQuery, options);
  const q = encodeURIComponent(
    built.mode === "moving_trains" && built.minFaves === null ? rawQuery.trim() : built.xQuery,
  );
  const modeParam = built.mode === "winning_shapes" ? "&mode=winning_shapes" : "";
  return `/tweets/search/recent?query=${q}&max_results=${String(maxResults)}${modeParam}`;
}
