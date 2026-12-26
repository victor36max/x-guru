import { createFileRoute } from "@tanstack/react-router";
import { VaultWorkspace } from "../workspaces/vault-workspace";

export const Route = createFileRoute("/vault")({
  component: VaultWorkspace,
});
