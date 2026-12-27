import { createFileRoute } from "@tanstack/react-router";
import { SettingsWorkspace } from "../workspaces/settings-workspace";

const SETTINGS_TABS = ["account", "xapi", "ai-providers", "windows"] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

export interface SettingsSearch {
  readonly tab?: SettingsTab;
}

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): SettingsSearch => {
    const raw = search["tab"];
    const tab = typeof raw === "string" ? SETTINGS_TABS.find((t) => t === raw) : undefined;
    return tab === undefined ? {} : { tab };
  },
  component: SettingsWorkspace,
});
