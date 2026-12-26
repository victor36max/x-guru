import { WorkspaceStub } from "./workspace-stub";

const LAB_CAPABILITIES = [
  "Batch-of-30 Containers & Binomial Hit-Probability Curve (no single-post vanity grades)",
  "Controlled Stall Diagnosis (3-topic 1-variable lock) & 8-Row Repair Table",
  "Weekly 5-Number Account Health Check & 6-Step Shadowban Self-Audit",
  "Second-Chance Resurrection Queue (48h TTL) & Creator Studio Readiness Bar",
] as const;

export function LabWorkspace() {
  return (
    <WorkspaceStub
      capabilities={LAB_CAPABILITIES}
      description="Diagnose performance calmly in batches of 30, run single-variable 10-post experiments, and verify account health in strict order."
      lineDotClass="bg-[#80a4ff]"
      nextStepHint="Complete the 5-Number Health Check inside Day-Zero Calibration to record your baseline audit and plan-adjusted median views."
      title="Lab"
    />
  );
}
