import { createFileRoute } from "@tanstack/react-router";
import { TodayWorkspace } from "../workspaces/today-workspace";

export const Route = createFileRoute("/")({
  component: TodayWorkspace,
});
