import { createFileRoute } from "@tanstack/react-router";
import { SettingsWorkspace } from "../workspaces/settings-workspace";

export const Route = createFileRoute("/settings")({
  component: SettingsWorkspace,
});
