import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useMemo, useState } from "react";
import { ModelPicker } from "../../components/model-picker";
import {
  BTN_SECONDARY,
  PORCELAIN_CARD,
  PORCELAIN_TAB_CLASS,
  SKELETON_ENAMEL,
} from "../../components/ui";
import {
  type ProviderSummaryDto,
  aiQueryKeys,
  deleteAiProviderCredential,
  fetchAiProviders,
} from "../../lib";
import {
  AiApiKeysTab,
  AiCustomProvidersTab,
  AiPiImportBanner,
  AiSubscriptionsTab,
  OAuthSignInDialog,
} from "./ai-provider-tabs";

function useDisconnectProviderMutation(
  setDisconnectingId: (id: string | null) => void,
  setSubStatus: (msg: string | null) => void,
  setSubError: (msg: string | null) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string) => deleteAiProviderCredential(providerId),
    onMutate: (providerId) => {
      setDisconnectingId(providerId);
      setSubStatus(null);
      setSubError(null);
    },
    onSuccess: ({ providerId }) => {
      setDisconnectingId(null);
      setSubStatus(`Disconnected ${providerId}.`);
      void queryClient.invalidateQueries({ queryKey: aiQueryKeys.providers });
      void queryClient.invalidateQueries({ queryKey: aiQueryKeys.models });
    },
    onError: (err) => {
      setDisconnectingId(null);
      setSubError(err instanceof Error ? err.message : "Could not disconnect provider.");
    },
  });
}

function useAiProvidersSectionState() {
  const [activeOAuthProvider, setActiveOAuthProvider] = useState<ProviderSummaryDto | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [subStatus, setSubStatus] = useState<string | null>(null);
  const [subError, setSubError] = useState<string | null>(null);

  const providersQuery = useQuery({
    queryKey: aiQueryKeys.providers,
    queryFn: fetchAiProviders,
    staleTime: 15_000,
  });
  const disconnectMutation = useDisconnectProviderMutation(
    setDisconnectingId,
    setSubStatus,
    setSubError,
  );
  const onRetry = useCallback(() => {
    void providersQuery.refetch();
  }, [providersQuery]);
  const onOpenOAuth = useCallback((provider: ProviderSummaryDto) => {
    setSubStatus(null);
    setSubError(null);
    setActiveOAuthProvider(provider);
  }, []);
  const onCloseOAuth = useCallback(() => {
    setActiveOAuthProvider(null);
  }, []);
  const onDisconnect = useCallback(
    (providerId: string) => {
      disconnectMutation.mutate(providerId);
    },
    [disconnectMutation],
  );

  return {
    providersQuery,
    activeOAuthProvider,
    disconnectingId,
    subStatus,
    subError,
    onRetry,
    onOpenOAuth,
    onCloseOAuth,
    onDisconnect,
  };
}

function DefaultModelCard({ connectedCount }: { readonly connectedCount: number }) {
  return (
    <div className={PORCELAIN_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
        <div>
          <h2 className="text-[15px] font-bold text-[#0f172a]">
            Default Model &amp; Thinking Level
          </h2>
          <p className="mt-0.5 text-[13px] text-[#475569]">
            Used by Ask Agent across X-Guru. Strictly human-in-the-loop — zero auto-posting or
            auto-replying.
          </p>
        </div>
        <span
          className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#334155]"
          data-testid="connected-providers-count"
        >
          {String(connectedCount)} connected
        </span>
      </div>
      <div className="p-5">
        <ModelPicker label="Default Model" persistDefaults showConfigureLink={false} />
      </div>
    </div>
  );
}

function AiProvidersTabsView({
  providers,
  subCount,
  customCount,
  s,
}: {
  readonly providers: readonly ProviderSummaryDto[];
  readonly subCount: number;
  readonly customCount: number;
  readonly s: ReturnType<typeof useAiProvidersSectionState>;
}) {
  return (
    <Tabs className="space-y-4" defaultValue="subscriptions">
      <TabsList
        aria-label="AI provider categories"
        className="flex flex-wrap gap-1.5 rounded-[8px] border border-[#cbd5e1] bg-[#f8fafc] p-1.5"
      >
        <TabsTab className={PORCELAIN_TAB_CLASS} value="subscriptions">
          Subscriptions (OAuth) ({String(subCount)})
        </TabsTab>
        <TabsTab className={PORCELAIN_TAB_CLASS} value="api-keys">
          API Keys
        </TabsTab>
        <TabsTab className={PORCELAIN_TAB_CLASS} value="custom">
          Custom Providers ({String(customCount)})
        </TabsTab>
      </TabsList>
      <TabsPanel value="subscriptions">
        <AiSubscriptionsTab
          disconnectingId={s.disconnectingId}
          errorMessage={s.subError}
          onDisconnect={s.onDisconnect}
          onSignIn={s.onOpenOAuth}
          providers={providers}
          statusMessage={s.subStatus}
        />
      </TabsPanel>
      <TabsPanel value="api-keys">
        <AiApiKeysTab providers={providers} />
      </TabsPanel>
      <TabsPanel value="custom">
        <AiCustomProvidersTab providers={providers} />
      </TabsPanel>
    </Tabs>
  );
}

export function SettingsAiProvidersSection() {
  const s = useAiProvidersSectionState();
  const providers = useMemo(() => s.providersQuery.data?.providers ?? [], [s.providersQuery.data]);
  const connectedCount = useMemo(() => providers.filter((p) => p.connected).length, [providers]);
  const subCount = useMemo(() => providers.filter((p) => p.supportsOAuth).length, [providers]);
  const customCount = useMemo(
    () => providers.filter((p) => p.isCustom || p.source === "builtin_override").length,
    [providers],
  );

  if (s.providersQuery.isError) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
        role="alert"
      >
        <span>Could not load AI Providers from the local X-Guru server.</span>
        <Button className={BTN_SECONDARY} onClick={s.onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (s.providersQuery.isLoading || s.providersQuery.data === undefined) {
    return (
      <div
        className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5"
        data-testid="ai-providers-loading"
      >
        <div className={`h-6 w-64 ${SKELETON_ENAMEL}`} />
        <div className={`h-24 w-full ${SKELETON_ENAMEL}`} />
        <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="settings-ai-providers">
      <DefaultModelCard connectedCount={connectedCount} />
      <AiPiImportBanner />
      <AiProvidersTabsView
        customCount={customCount}
        providers={providers}
        s={s}
        subCount={subCount}
      />
      <OAuthSignInDialog onClose={s.onCloseOAuth} provider={s.activeOAuthProvider} />
    </div>
  );
}
