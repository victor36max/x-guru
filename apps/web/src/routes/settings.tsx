import { createFileRoute } from "@tanstack/react-router";
import {
  type SettingsTab,
  SettingsWorkspace,
  parseSettingsTab,
} from "../workspaces/settings-workspace";

export interface SettingsSearch {
  readonly tab?: SettingsTab;
}

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): SettingsSearch => {
    const tab = parseSettingsTab(search["tab"]);
    return tab === undefined ? {} : { tab };
  },
  component: SettingsWorkspace,
});
