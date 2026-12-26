export type NumericClaimKind =
  | "currency"
  | "percentage"
  | "date_or_year"
  | "multiplier_or_ratio"
  | "quantity"
  | "label";

export interface NumericClaim {
  readonly kind: NumericClaimKind;
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  readonly context: string;
}

export interface NumericQaExtractionResult {
  readonly requiresVerification: boolean;
  readonly totalClaims: number;
  readonly claims: readonly NumericClaim[];
  readonly countsByKind: Readonly<Record<NumericClaimKind, number>>;
  readonly warningBanner: string | null;
}

const SPACE_COLLAPSE_RE = /\s+/gu;

const CLAIM_PATTERNS: readonly { readonly kind: NumericClaimKind; readonly pattern: RegExp }[] = [
  {
    kind: "currency",
    pattern:
      /(?:(?:USD|EUR|GBP)\s?)?(?:\$|€|£)\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s?[kKmMbB])?\b/gu,
  },
  {
    kind: "percentage",
    pattern: /[+-]?\d+(?:\.\d+)?%/gu,
  },
  {
    kind: "date_or_year",
    pattern:
      /\b(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2}|(?:19|20)\d{2}|Q[1-4](?:\s+\d{4})?)\b/gu,
  },
  {
    kind: "multiplier_or_ratio",
    pattern: /\b\d+(?:\.\d+)?x\b|\b\d+\s*\/\s*\d+\b/giu,
  },
  {
    kind: "label",
    pattern: /\b(?:Day\s+\d+|V[1-9]\d*|Slide\s+\d+|Part\s+\d+|[A-Z]{2,5}(?=:))\b/gu,
  },
  {
    kind: "quantity",
    pattern:
      /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s?[kKmMbB])?\b|\b\d+(?:\.\d+)?\s?(?:[kKmMbB]\b|\+|years?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|miles|km|followers|views|impressions|bookmarks|replies|posts|charts|kids|countries|slides|payouts?)\b|\b\d+(?:\.\d+)?\b/giu,
  },
];

function overlapsExisting(claims: readonly NumericClaim[], start: number, end: number): boolean {
  return claims.some((existing) => start < existing.end && end > existing.start);
}

function buildContextSlice(text: string, start: number, end: number): string {
  const contextStart = Math.max(0, start - 20);
  const contextEnd = Math.min(text.length, end + 20);
  return text.slice(contextStart, contextEnd).replaceAll(SPACE_COLLAPSE_RE, " ").trim();
}

function collectClaimsForPattern(
  text: string,
  kind: NumericClaimKind,
  pattern: RegExp,
  claims: NumericClaim[],
): void {
  const regex = new RegExp(pattern.source, pattern.flags);
  let match = regex.exec(text);
  while (match !== null) {
    const raw = match[0].trim();
    const leadingOffset = match[0].indexOf(raw);
    const start = match.index + Math.max(0, leadingOffset);
    const end = start + raw.length;
    if (raw.length > 0 && !overlapsExisting(claims, start, end)) {
      claims.push({ kind, raw, start, end, context: buildContextSlice(text, start, end) });
    }
    match = regex.exec(text);
  }
}

export function extractNumericClaims(text: string): NumericQaExtractionResult {
  const claims: NumericClaim[] = [];
  for (const spec of CLAIM_PATTERNS) {
    collectClaimsForPattern(text, spec.kind, spec.pattern, claims);
  }
  claims.sort((left, right) => left.start - right.start);

  const countsByKind: Record<NumericClaimKind, number> = {
    currency: 0,
    percentage: 0,
    date_or_year: 0,
    multiplier_or_ratio: 0,
    quantity: 0,
    label: 0,
  };
  for (const claim of claims) {
    countsByKind[claim.kind] += 1;
  }

  const totalClaims = claims.length;
  return {
    requiresVerification: totalClaims > 0,
    totalClaims,
    claims,
    countsByKind,
    warningBanner:
      totalClaims > 0
        ? `Verify all ${String(totalClaims)} highlighted number/date/currency/label claim(s) before posting — every mistake carries your name (Ch 16).`
        : null,
  };
}
