import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspace } from "../workspaces/studio-workspace";

export const Route = createFileRoute("/studio")({
  component: StudioWorkspace,
});
