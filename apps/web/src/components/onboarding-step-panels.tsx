import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { SyntheticEvent } from "react";
import { SettingsAiProvidersSection } from "../workspaces/settings/settings-ai-providers-section";
import {
  ArrowRightIcon,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PasswordField,
} from "./ui";

export interface Step1FormProps {
  readonly handle: string;
  readonly bearerToken: string;
  readonly hasExistingCredentials: boolean;
  readonly maskedBearerToken: string | null;
  readonly errorMessage: string | null;
  readonly isPending: boolean;
  readonly onHandleChange: (value: string) => void;
  readonly onTokenChange: (value: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

function PortalHint() {
  return (
    <p className="-mt-2 text-[12px] text-[#475569]">
      Need a token? Create an app in the{" "}
      <a
        className="font-semibold text-[#1548cc] underline underline-offset-2 hover:text-[#1e5bff]"
        href="https://developer.x.com/en/portal/dashboard"
        rel="noreferrer"
        target="_blank"
      >
        X Developer Portal
      </a>{" "}
      and copy your Bearer Token under Keys &amp; Tokens.
    </p>
  );
}

function Step1FormFields(p: Step1FormProps) {
  return (
    <div className="space-y-4 p-5">
      {p.hasExistingCredentials ? (
        <div className="rounded-[6px] border border-[#22b14c] bg-white px-3.5 py-2.5 text-[12px] text-[#0f172a]">
          Saved Bearer Token detected (
          <span className="tnum font-bold">{p.maskedBearerToken ?? "configured"}</span>). Enter a
          new token to replace it, or leave blank and sync your handle now.
        </div>
      ) : null}
      <PasswordField
        description="Read-only v2 token stored locally with 0600 permissions (never leaves your machine)."
        label="X API Bearer Token"
        name="onboardingBearerToken"
        onValueChange={p.onTokenChange}
        placeholder="Paste your X API v2 Bearer Token…"
        toggleLabel="Show X API Bearer Token"
        value={p.bearerToken}
      />
      <PortalHint />
      <Field className="space-y-1.5" name="onboardingHandle">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Your X @handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onHandleChange}
          placeholder="@yourhandle"
          value={p.handle}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Used to fetch your follower count, bio, pinned post, and recent posts for stage diagnosis.
        </FieldDescription>
      </Field>
      {p.errorMessage === null ? null : (
        <div
          className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] font-semibold text-[#b31623]"
          data-testid="onboarding-sync-error"
          role="alert"
        >
          {p.errorMessage}
        </div>
      )}
    </div>
  );
}

export function OnboardingStep1Form(p: Step1FormProps) {
  return (
    <form className={PORCELAIN_CARD} data-testid="onboarding-step1-form" onSubmit={p.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold text-[#0f172a]">
            Step 1 (Mandatory): Connect X API &amp; Sync Your X Profile
          </h2>
          <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
            Read-Only · Credit-Safe · Zero Polling
          </span>
        </div>
        <p className="mt-1 text-[13px] leading-[1.5] text-[#475569]">
          Before anything else, X-Guru reads your live profile and recent posts (2 cached calls) to
          diagnose your exact follower stage and hide out-of-stage tools.
        </p>
      </div>
      <Step1FormFields {...p} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <span className="text-[12px] text-[#475569]">
          Strictly read-only · zero auto-posts, zero auto-replies, zero background polling.
        </span>
        <Button
          className={BTN_PRIMARY}
          data-testid="onboarding-sync-btn"
          disabled={p.isPending}
          type="submit"
        >
          <span>{p.isPending ? "Syncing X Profile…" : "Sync My X Profile & Stats"}</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </form>
  );
}

export function OnboardingStep2Panel({
  onBack,
  onFinish,
}: {
  readonly onBack: () => void;
  readonly onFinish: () => void;
}) {
  return (
    <div className="space-y-4" data-testid="onboarding-step2-panel">
      <section className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div className="max-w-[62ch] space-y-1">
          <h2 className="text-[16px] font-bold text-white">
            Step 2 (Recommended): Connect an AI Provider for &ldquo;Ask Agent&rdquo;
          </h2>
          <p className="text-[13px] leading-[1.55] text-[#dbe4f5]">
            Sign in with SuperGrok / X Premium, Claude Pro/Max, ChatGPT Plus/Pro, GitHub Copilot,
            OpenRouter, API keys, local Ollama, or Pi import. Strict HITL — zero auto-posting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button className={BTN_SECONDARY} onClick={onBack}>
            Back to Snapshot
          </Button>
          <Button className={BTN_SECONDARY} data-testid="onboarding-skip-ai-btn" onClick={onFinish}>
            Set up AI later
          </Button>
          <Button
            className={BTN_PRIMARY}
            data-testid="onboarding-enter-cockpit-btn"
            onClick={onFinish}
          >
            <span>Enter My Cockpit</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Button>
        </div>
      </section>
      <SettingsAiProvidersSection />
    </div>
  );
}
