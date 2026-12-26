import { WorkspaceStub } from "./workspace-stub";

const RADAR_CAPABILITIES = [
  "<2h Moving-Train Quote Coach & First-20-Replies tracker",
  "Stranger-Room 4-Step Flow (Read -> Follow -> 1 Question)",
  "5 Standalone Reply Scaffolds & Receptionist-Reply Linter",
  "3-Bucket Critic Triage (Funny / Precise -> V2 / Mute) & Weekly 3-Regulars CRM",
] as const;

export function RadarWorkspace() {
  return (
    <WorkspaceStub
      capabilities={RADAR_CAPABILITIES}
      description="Engage early replies inside your 2-hour audition window and build real relationships while staying safely under the 80/day reply cap."
      lineDotClass="bg-[#ffc20e]"
      nextStepHint="Configure your 2-Hour Daily Availability Windows in Settings so every original post launches only when you can answer replies."
      title="Radar & Rooms"
    />
  );
}
