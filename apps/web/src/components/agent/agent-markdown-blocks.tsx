import { Button } from "@ui-sdk/react/button";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { copyToClipboard } from "../../lib";
import { CheckIcon } from "../icons";
import { CopyIcon } from "../studio-icons";
import { sanitizeImageUrl, sanitizeMarkdownUrl } from "./agent-markdown-helpers";

const COPY_FEEDBACK_MS = 2000;
type CopyState = "idle" | "copied" | "failed";

const COPY_BTN_BASE =
  "inline-flex cursor-pointer items-center gap-1 rounded-[4px] border bg-[#111b3e] px-2 py-0.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]";

function getCopyButtonAppearance(state: CopyState): {
  readonly className: string;
  readonly label: string;
} {
  if (state === "copied") {
    return { className: `${COPY_BTN_BASE} border-[#22b14c] text-[#86efac]`, label: "Copied" };
  }
  if (state === "failed") {
    return { className: `${COPY_BTN_BASE} border-[#e21d2d] text-[#fcc2c7]`, label: "Copy failed" };
  }
  return {
    className: `${COPY_BTN_BASE} border-[#24345e] text-[#dbe4f5] hover:border-[#4c7eff] hover:text-white active:bg-[#0b1230]`,
    label: "Copy",
  };
}

function useCopyCodeState(code: string) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    },
    [],
  );

  const handleCopy = useCallback(async () => {
    const ok = await copyToClipboard(code);
    setCopyState(ok ? "copied" : "failed");
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      resetTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  }, [code]);

  return { copyState, handleCopy };
}

export function MarkdownCodeBlock({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  const { copyState, handleCopy } = useCopyCodeState(code);
  const { className, label } = getCopyButtonAppearance(copyState);
  return (
    <div
      className="my-2 overflow-hidden rounded-[6px] border border-[#24345e] bg-[#080e24]"
      data-testid="agent-markdown-codeblock"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#24345e] bg-[#0b1230] px-3 py-1.5">
        <span className="truncate font-mono text-[11px] font-semibold text-[#94a3b8]">
          {language ?? ""}
        </span>
        <Button className={className} onClick={handleCopy}>
          {copyState === "copied" ? (
            <CheckIcon className="h-3 w-3 shrink-0" />
          ) : (
            <CopyIcon className="h-3 w-3 shrink-0" />
          )}
          <span>{label}</span>
        </Button>
      </div>
      <pre className="m-0 overflow-x-auto bg-[#080e24] p-3 font-mono text-[12px] leading-[1.55] text-[#dbe4f5]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownLink({
  href,
  children,
}: {
  readonly href?: string | undefined;
  readonly children?: ReactNode;
}) {
  const safeHref = href === undefined ? null : sanitizeMarkdownUrl(href);
  const isHttps = safeHref !== null && safeHref.startsWith("https:");
  const isWebLink =
    safeHref !== null && (safeHref.startsWith("https:") || safeHref.startsWith("http:"));

  const handleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        safeHref !== null &&
        isHttps &&
        typeof window.xguruDesktop?.openExternalAuthUrl === "function"
      ) {
        event.preventDefault();
        void Promise.resolve(window.xguruDesktop.openExternalAuthUrl(safeHref)).catch(() => {});
      }
    },
    [isHttps, safeHref],
  );

  if (safeHref === null) {
    return (
      <span className="text-[#94a3b8] underline decoration-dotted underline-offset-2">
        {children}
      </span>
    );
  }
  return (
    <a
      className="font-medium text-[#93c5fd] underline decoration-[#93c5fd]/60 underline-offset-2 transition-colors duration-150 hover:text-[#bfdbfe] hover:decoration-[#bfdbfe] focus-visible:rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
      href={safeHref}
      onClick={handleClick}
      rel={isWebLink ? "noopener noreferrer" : undefined}
      target={isWebLink ? "_blank" : undefined}
    >
      {children}
    </a>
  );
}

export function MarkdownImage({
  alt,
  src,
}: {
  readonly alt?: string | undefined;
  readonly src?: string | undefined;
}) {
  const safeSrc = src === undefined ? null : sanitizeImageUrl(src);
  if (safeSrc === null) {
    return <span className="text-[12px] text-[#94a3b8]">[{alt ?? "image"}]</span>;
  }
  return (
    <img
      alt={alt ?? ""}
      className="my-2 max-w-full rounded-[6px] border border-[#24345e]"
      loading="lazy"
      src={safeSrc}
    />
  );
}

export function MarkdownCheckbox({
  checked,
  type,
}: {
  readonly checked?: boolean | undefined;
  readonly type?: string | undefined;
}) {
  if (type !== "checkbox") {
    return null;
  }
  return (
    <input
      aria-label={checked === true ? "Completed task" : "Incomplete task"}
      checked={checked === true}
      className="pointer-events-none mr-1.5 inline-block h-3.5 w-3.5 translate-y-[2px] rounded-[3px] border border-[#36497a] bg-[#080e24] accent-[#1e5bff]"
      disabled
      readOnly
      type="checkbox"
    />
  );
}
