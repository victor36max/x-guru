import type { ExtraProps } from "react-markdown";

const ALLOWED_LINK_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);
const ALLOWED_IMAGE_PROTOCOLS = new Set(["https:", "http:"]);

type HastNode = NonNullable<ExtraProps["node"]>;
type HastChild = HastNode["children"][number];

export function sanitizeMarkdownUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_LINK_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

export function sanitizeImageUrl(rawUrl: string): string | null {
  const safe = sanitizeMarkdownUrl(rawUrl);
  if (safe === null) {
    return null;
  }
  const parsed = new URL(safe);
  return ALLOWED_IMAGE_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
}

export function markdownUrlTransform(url: string): string {
  return sanitizeMarkdownUrl(url) ?? "";
}

function collectHastText(nodes: readonly HastChild[]): string {
  let out = "";
  for (const child of nodes) {
    if (child.type === "text") {
      out += child.value;
    } else if (child.type === "element") {
      out += collectHastText(child.children);
    }
  }
  return out;
}

function extractLanguage(className: unknown): string | null {
  const tokens = Array.isArray(className)
    ? className.filter((item): item is string => typeof item === "string")
    : typeof className === "string"
      ? className.split(/\s+/u)
      : [];
  for (const token of tokens) {
    const match = /^language-([\w#+.-]+)$/u.exec(token);
    if (match?.[1] !== undefined && match[1].length > 0) {
      return match[1];
    }
  }
  return null;
}

export function extractCodeBlockData(node?: ExtraProps["node"]): {
  readonly code: string;
  readonly language: string | null;
} {
  if (node === undefined) {
    return { code: "", language: null };
  }
  const codeEl = node.children.find(
    (child): child is HastNode => child.type === "element" && child.tagName === "code",
  );
  const raw = collectHastText(codeEl === undefined ? node.children : codeEl.children);
  const code = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  const language = codeEl === undefined ? null : extractLanguage(codeEl.properties["className"]);
  return { code, language };
}
