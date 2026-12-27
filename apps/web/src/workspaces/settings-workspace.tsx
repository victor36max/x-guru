import { useQuery } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback } from "react";
import { BTN_SECONDARY, SKELETON_ENAMEL } from "../components/ui";
import { fetchProfile, fetchXApiStatus, queryKeys } from "../lib/api-client";
import type { ProfileResponseDto, XApiStatusDto } from "../lib/api-types";
import {
  SettingsAiProvidersSection,
  SettingsProfileSection,
  SettingsWindowsSection,
  SettingsXApiSection,
} from "./settings/index";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";

interface SettingsTabsProps {
  readonly data: ProfileResponseDto;
  readonly xapiStatus: XApiStatusDto | undefined;
}

const SETTINGS_TAB_VALUES = ["account", "xapi", "ai-providers", "windows"] as const;

function resolveInitialSettingsTab(): (typeof SETTINGS_TAB_VALUES)[number] {
  if (typeof window === "undefined") {
    return "account";
  }
  const param = new URLSearchParams(window.location.search).get("tab");
  const matched = SETTINGS_TAB_VALUES.find((v) => v === param);
  return matched ?? "account";
}

function SettingsTabs({ data, xapiStatus }: SettingsTabsProps) {
  return (
    <Tabs className="space-y-4" defaultValue={resolveInitialSettingsTab()}>
      <TabsList
        aria-label="Settings sections"
        className="flex flex-wrap gap-1.5 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5"
      >
        <TabsTab className={TAB_CLASS} value="account">
          Account &amp; Anchor
        </TabsTab>
        <TabsTab className={TAB_CLASS} value="xapi">
          X API &amp; Budget
        </TabsTab>
        <TabsTab className={TAB_CLASS} value="ai-providers">
          AI Providers &amp; Subscriptions
        </TabsTab>
        <TabsTab className={TAB_CLASS} value="windows">
          2h Availability Windows
        </TabsTab>
      </TabsList>
      <TabsPanel value="account">
        <SettingsProfileSection profile={data.profile} />
      </TabsPanel>
      <TabsPanel value="xapi">
        <SettingsXApiSection
          credentials={data.credentials}
          profile={data.profile}
          xapiStatus={xapiStatus}
        />
      </TabsPanel>
      <TabsPanel value="ai-providers">
        <SettingsAiProvidersSection />
      </TabsPanel>
      <TabsPanel value="windows">
        <SettingsWindowsSection profile={data.profile} />
      </TabsPanel>
    </Tabs>
  );
}

export function SettingsWorkspace() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 15_000,
  });
  const xapiQuery = useQuery({
    queryKey: queryKeys.xapiStatus,
    queryFn: fetchXApiStatus,
    staleTime: 15_000,
  });
  const handleRetry = useCallback(() => {
    void profileQuery.refetch();
    void xapiQuery.refetch();
  }, [profileQuery, xapiQuery]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Settings
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">
          Configure BYO X API v2 credentials, daily credit budget, AI providers and OAuth
          subscriptions, 2-hour reply availability windows, and your offline grounding anchor.
        </p>
      </div>
      {profileQuery.isError ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
          role="alert"
        >
          <span>Could not load Settings from the local X-Guru server.</span>
          <Button className={BTN_SECONDARY} onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : null}
      {profileQuery.isLoading || profileQuery.data === undefined ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-40 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <SettingsTabs data={profileQuery.data} xapiStatus={xapiQuery.data} />
      )}
    </div>
  );
}
