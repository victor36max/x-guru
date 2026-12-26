import { createFileRoute } from "@tanstack/react-router";
import { RadarWorkspace } from "../workspaces/radar-workspace";

export const Route = createFileRoute("/radar")({
  component: RadarWorkspace,
});
