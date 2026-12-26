import { WorkspaceStub } from "./workspace-stub";

const VAULT_CAPABILITIES = [
  "Text-Based Life Interviewer (rough & bilingual brain-dump friendly)",
  "Personal Story Bank with atomic only-I-know details",
  "Strict 3-Topic Pillar Lock (Money / Love / Can't Stop Arguing)",
  "2-Second Profile Match Scanner & 3x10 Topic-vs-Shape Discovery Matrix",
] as const;

export function VaultWorkspace() {
  return (
    <WorkspaceStub
      capabilities={VAULT_CAPABILITIES}
      description="Turn lived life into concrete stories, lock exactly 3 topic pillars, and surface repeatable winning formats."
      lineDotClass="bg-[#f8fafc]"
      nextStepHint="Run Day-Zero Calibration to scan your current bio and profile match, then feed your Story Bank with real concrete moments."
      title="Vault"
    />
  );
}
