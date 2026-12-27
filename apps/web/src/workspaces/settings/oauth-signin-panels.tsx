import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type MouseEvent, type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CopyIcon,
  ExternalLinkIcon,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PasswordField,
  RefreshIcon,
} from "../../components/ui";
import type { PublicAuthPromptDto } from "../../lib";
import { formatCountdown } from "./ai-provider-helpers";
import type { OAuthAuthUrlState, OAuthDeviceCodeState } from "./oauth-event-parser";

function DeviceCodeHeader({ secondsRemaining }: { readonly secondsRemaining: number | null }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[12px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        Device Verification Code
      </span>
      {secondsRemaining === null ? null : (
        <span
          className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-2.5 py-0.5 text-[12px] font-bold text-[#fde68a]"
          data-testid="oauth-countdown"
        >
          Expires in {formatCountdown(secondsRemaining)}
        </span>
      )}
    </div>
  );
}

function useDesktopDirectLinkClick(onOpenUrl: () => void) {
  return useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (typeof window.xguruDesktop?.openExternalAuthUrl === "function") {
        event.preventDefault();
        onOpenUrl();
      }
    },
    [onOpenUrl],
  );
}

export function DeviceCodePanel({
  deviceCode,
  secondsRemaining,
  copied,
  onCopyCode,
  onOpenUrl,
}: {
  readonly deviceCode: OAuthDeviceCodeState;
  readonly secondsRemaining: number | null;
  readonly copied: boolean;
  readonly onCopyCode: () => void;
  readonly onOpenUrl: () => void;
}) {
  const targetUrl = deviceCode.verificationUriComplete ?? deviceCode.verificationUri;
  const onDirectLinkClick = useDesktopDirectLinkClick(onOpenUrl);
  return (
    <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#080e24] p-4 text-[#f8fafc]">
      <DeviceCodeHeader secondsRemaining={secondsRemaining} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#24345e] bg-[#111b3e] px-4 py-3">
        <code
          className="tnum text-[24px] font-bold tracking-[0.14em] text-white"
          data-testid="oauth-device-code"
        >
          {deviceCode.userCode}
        </code>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopyCode}>
          <CopyIcon className="h-3.5 w-3.5" />
          {copied ? "Copied Code" : "Copy Code"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <a
          className="truncate text-[13px] font-semibold text-[#93c5fd] underline underline-offset-2 hover:text-white"
          href={targetUrl}
          onClick={onDirectLinkClick}
          rel="noopener noreferrer"
          target="_blank"
        >
          {deviceCode.verificationUri}
        </a>
        <Button className={BTN_PRIMARY} onClick={onOpenUrl}>
          <ExternalLinkIcon className="h-3.5 w-3.5" />
          Open Verification Page
        </Button>
      </div>
    </div>
  );
}

export function AuthUrlPanel({
  authUrl,
  onOpenUrl,
}: {
  readonly authUrl: OAuthAuthUrlState;
  readonly onOpenUrl: () => void;
}) {
  const onDirectLinkClick = useDesktopDirectLinkClick(onOpenUrl);
  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <p className="text-[13px] font-semibold text-[#0f172a]">
        {authUrl.instructions ?? "Continue sign-in in your browser, then return here."}
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button className={BTN_PRIMARY} onClick={onOpenUrl}>
          <ExternalLinkIcon className="h-3.5 w-3.5" />
          Open Sign-In Page
        </Button>
        <a
          className="truncate text-[12px] font-medium text-[#1548cc] underline underline-offset-2 hover:text-[#103194]"
          href={authUrl.url}
          onClick={onDirectLinkClick}
          rel="noopener noreferrer"
          target="_blank"
        >
          Direct sign-in link
        </a>
      </div>
    </div>
  );
}

function SelectPromptOptionButton({
  option,
  isDefault,
  disabled,
  onSelect,
}: {
  readonly option: { readonly id: string; readonly label: string; readonly description?: string };
  readonly isDefault: boolean;
  readonly disabled: boolean;
  readonly onSelect: (id: string) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(option.id);
  }, [onSelect, option.id]);

  return (
    <Button
      className="flex w-full items-start justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-left transition-colors duration-150 hover:border-[#1e5bff] hover:bg-[#eff4ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] disabled:opacity-45"
      disabled={disabled}
      onClick={handleClick}
    >
      <span className="space-y-0.5">
        <span className="block text-[13px] font-bold text-[#0f172a]">{option.label}</span>
        {option.description === undefined ? null : (
          <span className="block text-[12px] text-[#475569]">{option.description}</span>
        )}
      </span>
      {isDefault ? (
        <span className="shrink-0 rounded-full border border-[#bfdbfe] bg-[#eff4ff] px-2 py-0.5 text-[11px] font-semibold text-[#1548cc]">
          Recommended
        </span>
      ) : null}
    </Button>
  );
}

interface TextPromptFormProps {
  readonly prompt: Extract<
    PublicAuthPromptDto,
    { readonly type: "text" | "secret" | "manual_code" }
  >;
  readonly answering: boolean;
  readonly onSubmitAnswer: (value: string) => void;
}

function TextPromptForm({ prompt, answering, onSubmitAnswer }: TextPromptFormProps) {
  const [inputValue, setInputValue] = useState("");
  const handleFormSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSubmitAnswer(inputValue);
      setInputValue("");
    },
    [inputValue, onSubmitAnswer],
  );
  const placeholder =
    prompt.placeholder ??
    (prompt.type === "manual_code" ? "Paste the callback URL or code…" : "Enter response…");

  return (
    <form
      className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4"
      onSubmit={handleFormSubmit}
    >
      {prompt.type === "secret" ? (
        <PasswordField
          label={prompt.message}
          name="oauthSecretPrompt"
          onValueChange={setInputValue}
          placeholder={placeholder}
          toggleLabel="Show sign-in secret"
          value={inputValue}
        />
      ) : (
        <Field className="space-y-1.5" name="oauthManualCode">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>{prompt.message}</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={setInputValue}
            placeholder={placeholder}
            value={inputValue}
          />
        </Field>
      )}
      <div className="flex justify-end">
        <Button className={BTN_PRIMARY} disabled={answering} type="submit">
          {answering ? "Submitting…" : "Submit Verification"}
        </Button>
      </div>
    </form>
  );
}

export function PromptResponsePanel({
  prompt,
  answering,
  onSubmitAnswer,
}: {
  readonly prompt: PublicAuthPromptDto;
  readonly answering: boolean;
  readonly onSubmitAnswer: (value: string) => void;
}) {
  if (prompt.type === "select") {
    return (
      <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
        <p className="text-[13px] font-bold text-[#0f172a]">{prompt.message}</p>
        <div className="space-y-2">
          {prompt.options.map((opt) => (
            <SelectPromptOptionButton
              key={opt.id}
              disabled={answering}
              isDefault={prompt.default === opt.id}
              onSelect={onSubmitAnswer}
              option={opt}
            />
          ))}
        </div>
      </div>
    );
  }
  return <TextPromptForm answering={answering} onSubmitAnswer={onSubmitAnswer} prompt={prompt} />;
}

export function TroubleshootPanel({
  externalUrl,
  copiedUrl,
  onCopyUrl,
  onRestart,
}: {
  readonly externalUrl: string | null;
  readonly copiedUrl: boolean;
  readonly onCopyUrl: () => void;
  readonly onRestart: () => void;
}) {
  return (
    <div
      className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-3.5 text-[12px] text-[#334155]"
      data-testid="oauth-troubleshoot-panel"
    >
      <p className="font-semibold text-[#0f172a]">
        Browser popup or redirect didn&apos;t complete?
      </p>
      <ul className="list-disc space-y-1 pl-4">
        <li>Copy the verification URL and open it in the browser profile signed into your plan.</li>
        <li>
          If prompted, paste the callback URL or authorization code into the verification box.
        </li>
        <li>Restart the sign-in flow if the attempt timed out or you want another login method.</li>
      </ul>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {externalUrl === null ? null : (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopyUrl}>
            <CopyIcon className="h-3.5 w-3.5" />
            {copiedUrl ? "Link Copied" : "Copy Sign-In Link"}
          </Button>
        )}
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onRestart}>
          <RefreshIcon className="h-3.5 w-3.5" />
          Restart Sign-In
        </Button>
      </div>
    </div>
  );
}
