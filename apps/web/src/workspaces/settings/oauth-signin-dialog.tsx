import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CloseIcon,
  SKELETON_PORCELAIN,
} from "../../components/ui";
import { type ProviderSummaryDto, copyToClipboard, openExternalAuthUrl } from "../../lib";
import { getSubscriptionSubtitle } from "./ai-provider-helpers";
import {
  OAuthOutcomeBanners,
  OAuthStatusNotes,
  OAuthTroubleshootToggle,
} from "./oauth-dialog-parts";
import type { OAuthAttemptState } from "./oauth-event-parser";
import { AuthUrlPanel, DeviceCodePanel, PromptResponsePanel } from "./oauth-signin-panels";
import { useOAuthAttempt } from "./use-oauth-attempt";

function useClipboardFlag(text: string | null): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const onCopy = useCallback(() => {
    if (text !== null) {
      void (async () => {
        setCopied(await copyToClipboard(text));
      })();
    }
  }, [text]);
  return [copied, onCopy];
}

function useOAuthDialogActions(
  externalUrl: string | null,
  deviceCode: string | null,
  submitAnswer: (value: string) => Promise<void>,
) {
  const [copiedCode, onCopyCode] = useClipboardFlag(deviceCode);
  const [copiedUrl, onCopyUrl] = useClipboardFlag(externalUrl);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [popupWarning, setPopupWarning] = useState<string | null>(null);
  const onOpenExternal = useCallback(() => {
    if (externalUrl !== null) {
      const opened = openExternalAuthUrl(externalUrl);
      setPopupWarning(
        opened
          ? null
          : "Browser popup was blocked. Use the direct link or Copy Sign-In Link below.",
      );
    }
  }, [externalUrl]);
  const onSubmitAnswer = useCallback(
    (value: string) => {
      void submitAnswer(value);
    },
    [submitAnswer],
  );
  return {
    copiedCode,
    copiedUrl,
    troubleshootOpen,
    popupWarning,
    onOpenExternal,
    onCopyCode,
    onCopyUrl,
    onTroubleshootOpenChange: setTroubleshootOpen,
    onSubmitAnswer,
  };
}

interface OAuthDialogBodyProps {
  readonly provider: ProviderSummaryDto;
  readonly state: OAuthAttemptState;
  readonly externalUrl: string | null;
  readonly actions: ReturnType<typeof useOAuthDialogActions>;
  readonly onRestart: () => void;
}

function OAuthDialogBody(p: OAuthDialogBodyProps) {
  const isActive =
    p.state.phase === "starting" ||
    p.state.phase === "working" ||
    p.state.phase === "waiting_prompt";
  return (
    <div className="space-y-4 p-5">
      {p.state.phase === "starting" ? (
        <div className="space-y-2.5" data-testid="oauth-starting">
          <p className="text-[13px] font-semibold text-[#334155]">Starting local OAuth sign-in…</p>
          <div className={`h-16 w-full ${SKELETON_PORCELAIN}`} />
        </div>
      ) : null}
      {p.state.deviceCode === null || p.state.phase === "done" ? null : (
        <DeviceCodePanel
          copied={p.actions.copiedCode}
          deviceCode={p.state.deviceCode}
          onCopyCode={p.actions.onCopyCode}
          onOpenUrl={p.actions.onOpenExternal}
          secondsRemaining={p.state.secondsRemaining}
        />
      )}
      {p.state.authUrl === null ||
      p.state.deviceCode !== null ||
      p.state.phase === "done" ? null : (
        <AuthUrlPanel authUrl={p.state.authUrl} onOpenUrl={p.actions.onOpenExternal} />
      )}
      {p.state.pendingPrompt === null ? null : (
        <PromptResponsePanel
          answering={p.state.answering}
          onSubmitAnswer={p.actions.onSubmitAnswer}
          prompt={p.state.pendingPrompt}
        />
      )}
      <OAuthStatusNotes popupWarning={p.actions.popupWarning} state={p.state} />
      <OAuthOutcomeBanners onRestart={p.onRestart} providerName={p.provider.name} state={p.state} />
      <OAuthTroubleshootToggle
        copiedUrl={p.actions.copiedUrl}
        externalUrl={p.externalUrl}
        isActive={isActive}
        onCopyUrl={p.actions.onCopyUrl}
        onOpenChange={p.actions.onTroubleshootOpenChange}
        onRestart={p.onRestart}
        open={p.actions.troubleshootOpen}
      />
    </div>
  );
}

function OAuthDialogChrome({
  provider,
  isDone,
  children,
}: {
  readonly provider: ProviderSummaryDto;
  readonly isDone: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <DialogContent className="w-[min(94vw,540px)] overflow-hidden rounded-[8px] border border-[#1e5bff] bg-[#f8fafc] p-0 text-[#0f172a]">
      <div className="flex items-start justify-between gap-3 border-b border-[#cbd5e1] bg-[#080e24] px-5 py-4 text-[#f8fafc]">
        <div className="min-w-0">
          <DialogTitle className="text-[16px] font-bold text-white">
            Sign in to {provider.name}
          </DialogTitle>
          <DialogDescription className="mt-0.5 text-[12px] text-[#94a3b8]">
            {getSubscriptionSubtitle(provider)} · Credentials stay local in auth.json (0600).
          </DialogDescription>
        </div>
        <DialogClose
          aria-label="Close sign-in dialog"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#dbe4f5] hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
        >
          <CloseIcon className="h-4 w-4" />
        </DialogClose>
      </div>
      {children}
      <div className="flex items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3">
        <span className="text-[12px] text-[#475569]">
          {isDone ? "Safe to close this dialog." : "Closing cancels the in-flight sign-in attempt."}
        </span>
        <DialogClose className={isDone ? BTN_PRIMARY : BTN_PORCELAIN_SECONDARY}>
          {isDone ? "Done" : "Cancel"}
        </DialogClose>
      </div>
    </DialogContent>
  );
}

function useAutoOpenDesktopAuthUrl(authUrl: string | null, isDone: boolean) {
  const autoOpenedUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (authUrl === null || isDone || autoOpenedUrlRef.current === authUrl) {
      return;
    }
    if (typeof window.xguruDesktop?.openExternalAuthUrl !== "function") {
      return;
    }
    autoOpenedUrlRef.current = authUrl;
    openExternalAuthUrl(authUrl);
  }, [authUrl, isDone]);
}

function getExternalOAuthUrl(state: OAuthAttemptState): string | null {
  return state.deviceCode === null
    ? (state.authUrl?.url ?? null)
    : (state.deviceCode.verificationUriComplete ?? state.deviceCode.verificationUri);
}

function OAuthDialogSession({
  provider,
  onClose,
  onRestart,
}: {
  readonly provider: ProviderSummaryDto;
  readonly onClose: () => void;
  readonly onRestart: () => void;
}) {
  const { state, submitAnswer, cancelActiveAttempt } = useOAuthAttempt(provider.id);
  const externalUrl = getExternalOAuthUrl(state);
  useAutoOpenDesktopAuthUrl(state.deviceCode === null ? externalUrl : null, state.phase === "done");
  const actions = useOAuthDialogActions(
    externalUrl,
    state.deviceCode?.userCode ?? null,
    submitAnswer,
  );
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        cancelActiveAttempt();
        onClose();
      }
    },
    [cancelActiveAttempt, onClose],
  );
  const handleRestart = useCallback(() => {
    cancelActiveAttempt();
    onRestart();
  }, [cancelActiveAttempt, onRestart]);

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogBackdrop className="fixed inset-0 bg-[#080e24]/75" />
      <OAuthDialogChrome isDone={state.phase === "done"} provider={provider}>
        <OAuthDialogBody
          actions={actions}
          externalUrl={externalUrl}
          onRestart={handleRestart}
          provider={provider}
          state={state}
        />
      </OAuthDialogChrome>
    </Dialog>
  );
}

export interface OAuthSignInDialogProps {
  readonly provider: ProviderSummaryDto | null;
  readonly onClose: () => void;
}

export function OAuthSignInDialog({ provider, onClose }: OAuthSignInDialogProps) {
  const [sessionNonce, setSessionNonce] = useState(0);
  const handleRestart = useCallback(() => {
    setSessionNonce((n) => n + 1);
  }, []);
  if (provider === null) {
    return null;
  }
  return (
    <OAuthDialogSession
      key={`${provider.id}-${String(sessionNonce)}`}
      onClose={onClose}
      onRestart={handleRestart}
      provider={provider}
    />
  );
}
