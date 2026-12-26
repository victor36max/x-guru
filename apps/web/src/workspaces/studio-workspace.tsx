import { WorkspaceStub } from "./workspace-stub";

const STUDIO_CAPABILITIES = [
  "4-Line Intro Studio with hard 10:00 lock timer & version log",
  "Forced 5-Line Hook Lab, 8 Archetypes & 40 Post Starters",
  "Bookmarkable List Editor, Bilingual Human Diff & 2,000x2,000px Visual Shapes",
  "60-Second 5-Check Publish Gate with auto link-to-reply splitter & V2 Studio",
] as const;

export function StudioWorkspace() {
  return (
    <WorkspaceStub
      capabilities={STUDIO_CAPABILITIES}
      description="Write stranger-legible posts on high-contrast Porcelain surfaces with zero AI auto-posting and zero passive Drafts graveyard."
      lineDotClass="bg-[#22b14c]"
      nextStepHint="Finish Day-Zero Calibration to score your baseline posts and lock your starting stage before drafting your Day 1 4-line intro."
      title="Studio"
    />
  );
}
