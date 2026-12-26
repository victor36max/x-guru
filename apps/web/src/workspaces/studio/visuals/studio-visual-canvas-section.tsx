import { Button } from "@ui-sdk/react/button";
import { BTN_PORCELAIN_SECONDARY, PORCELAIN_CARD } from "../../../components/ui";
import { ActiveTemplateEditor } from "./visual-active-editor";
import { useVisualCanvasController } from "./visual-canvas-hooks";
import { CarouselCompletenessCard } from "./visual-carousel-card";
import { VisualMetaRowPrimary, VisualMetaRowSecondary } from "./visual-meta-fields";
import { VisualPreviewPane } from "./visual-preview-pane";
import { ViralFormatScorecardCard, VisualDedupAndVideoCards } from "./visual-qa-cards";

function VisualEditorPanel({ c }: { readonly c: ReturnType<typeof useVisualCanvasController> }) {
  return (
    <div className={`${PORCELAIN_CARD} space-y-4 p-4 xl:col-span-7`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-bold text-[#0f172a]">
            2,000×2,000px Visual Shape Canvas
          </h2>
          <p className="text-[12px] text-[#475569]">
            Build phone-legible charts with @handle watermark &amp; humorous small-print disclaimer.
          </p>
        </div>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={c.handleToggleTheme}>
          Theme: {c.activeSpec.theme === "porcelain" ? "Porcelain White" : "Midnight Enamel"}
        </Button>
      </div>
      <VisualMetaRowPrimary
        kind={c.kind}
        onKindChange={c.handleKindChange}
        onUpdateSpec={c.updateActiveSpec}
        spec={c.activeSpec}
      />
      <VisualMetaRowSecondary onUpdateSpec={c.updateActiveSpec} spec={c.activeSpec} />
      <ActiveTemplateEditor onChangeSpec={c.updateActiveSpec} spec={c.activeSpec} />
    </div>
  );
}

export interface StudioVisualCanvasSectionProps {
  readonly handle: string;
  readonly activePostId: string | null;
}

export function StudioVisualCanvasSection({
  handle,
  activePostId,
}: StudioVisualCanvasSectionProps) {
  const c = useVisualCanvasController(handle, activePostId);
  return (
    <div className="space-y-5" data-testid="visual-canvas-section">
      <div className="grid gap-5 xl:grid-cols-12">
        <VisualEditorPanel c={c} />
        <div className="xl:col-span-5">
          <VisualPreviewPane
            errorMessage={c.errorMessage}
            exportPending={c.exportPending}
            mobilePreview={c.mobilePreview}
            numericQaConfirmed={c.numericQaConfirmed}
            onCopySvg={c.handleCopySvg}
            onExportPng={c.handleExportPng}
            onNumericQaChange={c.handleNumericQaChange}
            onSaveAsset={c.handleSaveAsset}
            onToggleMobile={c.handleToggleMobile}
            qaReport={c.qaReport}
            savePending={c.savePending}
            spec={c.activeSpec}
            statusMessage={c.statusMessage}
            svg={c.svg}
          />
        </div>
      </div>
      <ViralFormatScorecardCard />
      <VisualDedupAndVideoCards />
      <CarouselCompletenessCard
        currentSvg={c.svg}
        currentTitle={c.activeSpec.title}
        currentWatermark={c.activeSpec.watermarkHandle}
      />
    </div>
  );
}
