import { createFileRoute } from "@tanstack/react-router";
import { LabWorkspace } from "../workspaces/lab-workspace";

export const Route = createFileRoute("/lab")({
  component: LabWorkspace,
});
