import { createFileRoute } from "@tanstack/react-router";
import { CalibrationWorkspace } from "../workspaces/calibration-workspace";

export const Route = createFileRoute("/calibration")({
  component: CalibrationWorkspace,
});
