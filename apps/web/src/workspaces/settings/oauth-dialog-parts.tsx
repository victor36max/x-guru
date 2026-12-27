import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import {
  BTN_PORCELAIN_SECONDARY,
  CheckIcon,
  ExternalLinkIcon,
  RefreshIcon,
} from "../../components/ui";
import type { OAuthAttemptState } from "./oauth-event-parser";
import { TroubleshootPanel } from "./oauth-signin-panels";

export function OAuthOutcomeBanners({
  providerName,
  state,
  onRestart,
}: {
  readonly providerName: string;
  readonly state: OAuthAttemptState;
  readonly onRestart: () => void;
}) {
  return (
    <>
      {state.phase === "done" ? (
        <output
          className="flex items-start gap-3 rounded-[6px] border border-[#22b14c] bg-[#ecfdf3] p-4 text-[#125c28]"
          data-testid="oauth-connected-banner"
        >
          <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#22b14c]" />
          <div>
            <p className="text-[14px] font-bold">{providerName} connected</p>
            <p className="mt-0.5 text-[12px]">
              Your OAuth token is stored locally in auth.json. Models from this provider are ready
              in the Model Picker.
            </p>
          </div>
        </output>
      ) : null}
      {state.errorMessage === null ? null : (
        <div
          className="space-y-2 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3.5 text-[13px] text-[#991b1b]"
          data-testid="oauth-error-banner"
          role="alert"
        >
          <p className="font-semibold">{state.errorMessage}</p>
          {state.phase === "error" ? (
            <Button className={BTN_PORCELAIN_SECONDARY} onClick={onRestart}>
              <RefreshIcon className="h-3.5 w-3.5" />
              Try Again
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}

export function OAuthStatusNotes({
  state,
  popupWarning,
}: {
  readonly state: OAuthAttemptState;
  readonly popupWarning: string | null;
}) {
  return (
    <>
      {state.infoNote === null || state.phase === "done" ? null : (
        <div className="space-y-1.5 rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px] text-[#334155]">
          <p>{state.infoNote.message}</p>
          {state.infoNote.links.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {state.infoNote.links.map((link) => (
                <a
                  key={link.url}
                  className="inline-flex items-center gap-1 font-semibold text-[#1548cc] underline underline-offset-2 hover:text-[#103194] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff]"
                  href={link.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {link.label ?? link.url}
                  <ExternalLinkIcon className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      )}
      {state.progressMessage === null ||
      state.phase === "done" ||
      state.phase === "error" ? null : (
        <output className="block text-[12px] font-medium text-[#475569]">
          {state.progressMessage}
        </output>
      )}
      {popupWarning === null ? null : (
        <p
          className="rounded-[6px] border border-[#f59e0b] bg-[#fffbeb] px-3 py-2 text-[12px] font-semibold text-[#92400e]"
          role="alert"
        >
          {popupWarning}
        </p>
      )}
    </>
  );
}

export function OAuthTroubleshootToggle(p: {
  readonly isActive: boolean;
  readonly open: boolean;
  readonly externalUrl: string | null;
  readonly copiedUrl: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCopyUrl: () => void;
  readonly onRestart: () => void;
}) {
  if (!p.isActive) {
    return null;
  }
  return (
    <Collapsible className="space-y-2.5" onOpenChange={p.onOpenChange} open={p.open}>
      <CollapsibleTrigger className="cursor-pointer text-[12px] font-semibold text-[#1548cc] underline underline-offset-2 hover:text-[#103194] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff]">
        {p.open ? "Hide troubleshooting" : "Doesn't work?"}
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <TroubleshootPanel
          copiedUrl={p.copiedUrl}
          externalUrl={p.externalUrl}
          onCopyUrl={p.onCopyUrl}
          onRestart={p.onRestart}
        />
      </CollapsiblePanel>
    </Collapsible>
  );
}
