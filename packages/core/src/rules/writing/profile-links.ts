export const X_UNDER_THE_HOOD_URL = "https://x.com/i/jf/under_the_hood";

export type BioPinnedLinkSeverity = "clean" | "bio_link_warning" | "pinned_label_risk";

export interface BioPinnedLinkScanInput {
  readonly bioText?: string | null;
  readonly pinnedPostText?: string | null;
}

export interface BioPinnedLinkScanResult {
  readonly hasBioRisk: boolean;
  readonly hasPinnedPostRisk: boolean;
  readonly hasAnyRisk: boolean;
  readonly severity: BioPinnedLinkSeverity;
  readonly bioLinks: readonly string[];
  readonly bioShorteners: readonly string[];
  readonly pinnedLinks: readonly string[];
  readonly pinnedShorteners: readonly string[];
  readonly warnings: readonly string[];
  readonly underTheHoodUrl: typeof X_UNDER_THE_HOOD_URL;
}

const RAW_URL_RE = /\b(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/giu;
const SHORTENER_HOSTS = [
  "t.co",
  "bit.ly",
  "tinyurl.com",
  "goo.gl",
  "ow.gl",
  "ow.ly",
  "buff.ly",
  "is.gd",
  "rebrand.ly",
  "rb.gy",
  "lnkd.in",
  "linktr.ee",
  "cutt.ly",
  "shorturl.at",
] as const;
const SHORTENER_HOST_PATTERN = SHORTENER_HOSTS.map((host) => host.replaceAll(".", "\\.")).join("|");
const BARE_SHORTENER_RE = new RegExp(`\\b(?:${SHORTENER_HOST_PATTERN})\\/[^\\s<>()]+`, "giu");
const SHORTENER_HOST_RE = new RegExp(
  `^(?:https?:\\/\\/)?(?:www\\.)?(?:${SHORTENER_HOST_PATTERN})(?:\\/|$)`,
  "iu",
);
const X_INTERNAL_URL_RE = /^https?:\/\/(?:www\.)?(?:x|twitter)\.com(?:\/|$)/iu;
const TRAILING_PUNCT_RE = /[.,!?;:)\]]+$/u;

function cleanCandidateUrl(raw: string): string {
  return raw.replace(TRAILING_PUNCT_RE, "");
}

function extractRiskyLinks(text: string | null | undefined): {
  readonly links: readonly string[];
  readonly shorteners: readonly string[];
} {
  if (text === null || text === undefined || text.trim().length === 0) {
    return { links: [], shorteners: [] };
  }
  const linksSet = new Set<string>();
  const shortenersSet = new Set<string>();

  const withoutFullUrls = text.replaceAll(RAW_URL_RE, (rawMatch) => {
    const url = cleanCandidateUrl(rawMatch);
    if (url.length === 0) {
      return " ";
    }
    if (SHORTENER_HOST_RE.test(url)) {
      shortenersSet.add(url);
      linksSet.add(url);
      return " ";
    }
    if (!X_INTERNAL_URL_RE.test(url)) {
      linksSet.add(url);
    }
    return " ";
  });

  for (const match of withoutFullUrls.matchAll(BARE_SHORTENER_RE)) {
    const url = cleanCandidateUrl(match[0]);
    if (url.length > 0) {
      shortenersSet.add(url);
      linksSet.add(url);
    }
  }

  return {
    links: [...linksSet],
    shorteners: [...shortenersSet],
  };
}

export function scanBioAndPinnedLinks(input: BioPinnedLinkScanInput): BioPinnedLinkScanResult {
  const bioFound = extractRiskyLinks(input.bioText);
  const pinnedFound = extractRiskyLinks(input.pinnedPostText);
  const hasBioRisk = bioFound.links.length > 0;
  const hasPinnedPostRisk = pinnedFound.links.length > 0;
  const hasAnyRisk = hasBioRisk || hasPinnedPostRisk;
  const warnings: string[] = [];

  if (hasPinnedPostRisk) {
    const shortenerNote =
      pinnedFound.shorteners.length > 0
        ? ` (including shortener: ${pinnedFound.shorteners.join(", ")})`
        : "";
    warnings.push(
      `Pinned post contains external link/shortener${shortenerNote} (${pinnedFound.links.join(", ")}). A bad link in a pinned post can trigger a 1-week account label (followers still see posts, strangers don't). Remove the link from the pinned post and check ${X_UNDER_THE_HOOD_URL}.`,
    );
  }

  if (hasBioRisk) {
    const shortenerNote =
      bioFound.shorteners.length > 0
        ? ` including shortener (${bioFound.shorteners.join(", ")})`
        : "";
    warnings.push(
      `Profile bio contains raw external link${shortenerNote} (${bioFound.links.join(", ")}). Move URLs to X's dedicated Website field instead of raw bio text/shorteners to avoid 1-week account visibility labels.`,
    );
  }

  let severity: BioPinnedLinkSeverity = "clean";
  if (hasPinnedPostRisk) {
    severity = "pinned_label_risk";
  } else if (hasBioRisk) {
    severity = "bio_link_warning";
  }

  return {
    hasBioRisk,
    hasPinnedPostRisk,
    hasAnyRisk,
    severity,
    bioLinks: bioFound.links,
    bioShorteners: bioFound.shorteners,
    pinnedLinks: pinnedFound.links,
    pinnedShorteners: pinnedFound.shorteners,
    warnings,
    underTheHoodUrl: X_UNDER_THE_HOOD_URL,
  };
}
