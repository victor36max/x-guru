import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import { badgeClassesForTone, getProviderAuthBadge } from "../../components/model-picker-helpers";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  PORCELAIN_CARD,
} from "../../components/ui";
import type { ProviderSummaryDto } from "../../lib";
import {
  formatTokenExpiry,
  getSubscriptionSubtitle,
  sortSubscriptionProviders,
} from "./ai-provider-helpers";

function SubscriptionRowMeta({ provider }: { readonly provider: ProviderSummaryDto }) {
  const badge = getProviderAuthBadge(provider);
  const expiry = formatTokenExpiry(provider.expiresAt);
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] font-bold text-[#0f172a]">{provider.name}</span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClassesForTone(badge.tone, "porcelain")}`}
          data-testid={`subscription-status-${provider.id}`}
        >
          {provider.connected ? `Connected · ${badge.label}` : "Not connected"}
        </span>
      </div>
      <p className="text-[13px] text-[#475569]">{getSubscriptionSubtitle(provider)}</p>
      <p className="tnum text-[12px] text-[#64748b]">
        {String(provider.modelCount)} {provider.modelCount === 1 ? "model" : "models"}
        {expiry === null ? "" : ` · Token expires ${expiry}`}
      </p>
    </div>
  );
}

function SubscriptionCardRow({
  provider,
  disconnectingId,
  onSignIn,
  onDisconnect,
}: {
  readonly provider: ProviderSummaryDto;
  readonly disconnectingId: string | null;
  readonly onSignIn: (provider: ProviderSummaryDto) => void;
  readonly onDisconnect: (providerId: string) => void;
}) {
  const canDisconnect = provider.authKind === "oauth" || provider.authKind === "api_key";
  const isDisconnecting = disconnectingId === provider.id;
  const handleSignIn = useCallback(() => {
    onSignIn(provider);
  }, [onSignIn, provider]);
  const handleDisconnect = useCallback(() => {
    onDisconnect(provider.id);
  }, [onDisconnect, provider.id]);

  return (
    <li
      className="flex flex-col gap-3 border-b border-[#cbd5e1] px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
      data-testid={`subscription-row-${provider.id}`}
    >
      <SubscriptionRowMeta provider={provider} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={provider.connected ? BTN_PORCELAIN_SECONDARY : BTN_PRIMARY}
          onClick={handleSignIn}
        >
          {provider.connected ? `Reconnect ${provider.name}` : `Sign in to ${provider.name}`}
        </Button>
        {canDisconnect ? (
          <Button
            className={BTN_DANGER_PORCELAIN}
            data-agent-confirm={`Disconnects ${provider.name} and removes its stored local credential`}
            disabled={isDisconnecting}
            onClick={handleDisconnect}
          >
            {isDisconnecting ? "Disconnecting…" : `Disconnect ${provider.name}`}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function SubscriptionsNotices({
  errorMessage,
  statusMessage,
}: {
  readonly errorMessage: string | null;
  readonly statusMessage: string | null;
}) {
  return (
    <>
      {errorMessage === null ? null : (
        <div
          className="border-b border-[#e21d2d] bg-[#fef2f2] px-5 py-2.5 text-[13px] font-semibold text-[#991b1b]"
          role="alert"
        >
          {errorMessage}
        </div>
      )}
      {statusMessage === null ? null : (
        <output className="block border-b border-[#86efac] bg-[#ecfdf3] px-5 py-2.5 text-[13px] font-semibold text-[#125c28]">
          {statusMessage}
        </output>
      )}
    </>
  );
}

export interface AiSubscriptionsTabProps {
  readonly providers: readonly ProviderSummaryDto[];
  readonly disconnectingId: string | null;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly onSignIn: (provider: ProviderSummaryDto) => void;
  readonly onDisconnect: (providerId: string) => void;
}

export function AiSubscriptionsTab({
  providers,
  disconnectingId,
  statusMessage,
  errorMessage,
  onSignIn,
  onDisconnect,
}: AiSubscriptionsTabProps) {
  const subscriptionProviders = sortSubscriptionProviders(providers);

  return (
    <div className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          OAuth Subscriptions (Zero Extra API Spend)
        </h3>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Sign in with your existing AI subscription. Tokens stay local in{" "}
          <code className="rounded bg-[#e2e8f0] px-1 py-0.5 text-[12px]">auth.json</code> (0600) and
          never enter the browser.
        </p>
      </div>
      <SubscriptionsNotices errorMessage={errorMessage} statusMessage={statusMessage} />
      {subscriptionProviders.length === 0 ? (
        <div className="px-5 py-6 text-[13px] text-[#475569]">
          No OAuth subscription providers are registered in the current runtime.
        </div>
      ) : (
        <ul aria-label="OAuth subscription providers">
          {subscriptionProviders.map((provider) => (
            <SubscriptionCardRow
              key={provider.id}
              disconnectingId={disconnectingId}
              onDisconnect={onDisconnect}
              onSignIn={onSignIn}
              provider={provider}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
