import type { AvailabilityWindow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogViewport,
} from "@ui-sdk/react/dialog";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CloseIcon,
  SelectField,
} from "../../components/ui";
import type { PostDto } from "../../lib";
import { useGateController } from "./studio-gate-hooks";
import { PublishOutcomeBanner } from "./studio-gate-outcome";
import {
  GateFiveChecksCard,
  GateReadAloudAndNumericCard,
  GateSendabilitySection,
} from "./studio-gate-sections";
import type { StudioDraftState } from "./studio-state";

export interface StudioPublishGateDialogProps {
  readonly open: boolean;
  readonly draft: StudioDraftState;
  readonly xApiEnabled: boolean;
  readonly availabilityWindows: readonly AvailabilityWindow[];
  readonly existingScheduledMs: readonly number[];
  readonly nowMs: number;
  readonly onOpenChange: (open: boolean) => void;
  readonly onPatchDraft: (patch: Partial<StudioDraftState>) => void;
  readonly onEnsurePostSaved: (override?: Partial<StudioDraftState>) => Promise<PostDto>;
  readonly onTrashCurrent: () => void;
  readonly onPublishedOrQueued: () => void;
}

interface GatePreviewPairProps {
  readonly mainBody: string;
  readonly replyText: string;
  readonly isSplitLink: boolean;
}

function GatePreviewPair({ mainBody, replyText, isSplitLink }: GatePreviewPairProps) {
  return (
    <div className="grid grid-cols-1 gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4 sm:grid-cols-2">
      <div>
        <p className="text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase">
          Confirmed Main Post
        </p>
        <p className="mt-1 whitespace-pre-line text-[13px] text-[#0f172a]">{mainBody}</p>
      </div>
      <div>
        <p className="text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase">
          Confirmed Reply #1 {isSplitLink ? "(Auto-Split Link)" : "(Seeded Comment)"}
        </p>
        <p className="mt-1 whitespace-pre-line text-[13px] text-[#0f172a]">
          {replyText.length > 0 ? replyText : "No Reply #1 attached (optional)."}
        </p>
      </div>
    </div>
  );
}

function GateSpacingBox({ g }: { readonly g: ReturnType<typeof useGateController> }) {
  const { evalState } = g;
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          Optional: Opt-In Self-Competition Spacing Queue (100% / 63% / 44% / 25%)
        </h3>
        <span className="tnum rounded-full border border-[#1e5bff] bg-[#eff4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#1548cc]">
          Slot score: {String(evalState.activeSlotScore)}%
        </span>
      </div>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SelectField
          items={evalState.slotSelectItems}
          label="2-Hour Availability Window Slot"
          onValueChange={g.onSelectSlot}
          value={evalState.selectedSlot?.iso ?? ""}
        />
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={!evalState.canShipOrQueue || g.queuePending}
          onClick={g.onQueueClick}
        >
          {g.queuePending ? "Queueing…" : "Add to Spacing Queue"}
        </Button>
      </div>
    </div>
  );
}

interface GateFooterProps {
  readonly hasPostId: boolean;
  readonly xApiEnabled: boolean;
  readonly estimatedCalls: number;
  readonly canShipOrQueue: boolean;
  readonly shipPending: boolean;
  readonly onTrash: () => void;
  readonly onShip: () => void;
}

function GateFooter(p: GateFooterProps) {
  const label = p.shipPending
    ? "Shipping…"
    : p.xApiEnabled
      ? `Confirm & Publish to X (${String(p.estimatedCalls)} Call${p.estimatedCalls === 1 ? "" : "s"})`
      : "Ship Now (Copy + x.com/intent)";
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <div className="flex items-center gap-2">
        {p.hasPostId ? (
          <Button className={BTN_DANGER_PORCELAIN} onClick={p.onTrash}>
            Trash Scratchpad
          </Button>
        ) : null}
        <span className="text-[12px] text-[#475569]">
          {p.xApiEnabled
            ? `X API ON · ${String(p.estimatedCalls)} billable call${p.estimatedCalls === 1 ? "" : "s"}`
            : "X API OFF · Local Mode (0 calls)"}
        </span>
      </div>
      <Button
        className={BTN_PRIMARY}
        disabled={!p.canShipOrQueue || p.shipPending}
        onClick={p.onShip}
      >
        {label}
      </Button>
    </div>
  );
}

function GateHeader() {
  return (
    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#cbd5e1] bg-[#080e24] px-5 py-4 text-[#f8fafc]">
      <div>
        <DialogTitle className="text-[16px] font-bold text-white">
          60-Second 5-Check Publish Gate (Ch 23)
        </DialogTitle>
        <DialogDescription className="mt-0.5 text-[12px] text-[#94a3b8]">
          4–5/5 + Read Aloud unlocks shipping. 3/5 requires an inline Line-1 rewrite. Zero passive
          drafts.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close publish gate"
        className="rounded-[4px] border border-[#24345e] bg-[#111b3e] p-1.5 text-[#dbe4f5] hover:border-[#4c7eff]"
      >
        <CloseIcon className="h-4 w-4" />
      </DialogClose>
    </div>
  );
}

function GateBodyTop({
  props,
  g,
}: {
  readonly props: StudioPublishGateDialogProps;
  readonly g: ReturnType<typeof useGateController>;
}) {
  const { evalState } = g;
  return (
    <>
      <GateSendabilitySection
        onChangeWho={g.onChangeWho}
        onChangeWhy={g.onChangeWhy}
        who={props.draft.sendabilityWho}
        why={props.draft.sendabilityWhy}
      />
      <GateFiveChecksCard
        checks={g.checks}
        gateEval={evalState.gateEval}
        line1Rewrite={g.line1Rewrite}
        onApplyLine1Rewrite={g.onApplyLine1Rewrite}
        onChangeLine1Rewrite={g.setLine1Rewrite}
        onToggleOnlyI={g.onToggleOnlyI}
        onToggleSendable={g.onToggleSendable}
        onToggleStay={g.onToggleStay}
        onToggleStop={g.onToggleStop}
        onToggleStranger={g.onToggleStranger}
        sendabilitySentence={evalState.sendability.formattedSentence}
        sendabilityValid={evalState.sendability.valid}
      />
      <GateReadAloudAndNumericCard
        numericQa={evalState.numericQa}
        numericQaVerified={props.draft.numericQaVerified}
        onToggleNumericQa={g.onToggleNumericQa}
        onToggleReadAloud={g.onToggleReadAloud}
        readAloud={g.readAloud}
      />
    </>
  );
}

function GateBody({
  props,
  g,
}: {
  readonly props: StudioPublishGateDialogProps;
  readonly g: ReturnType<typeof useGateController>;
}) {
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
      <GateBodyTop g={g} props={props} />
      <GatePreviewPair
        isSplitLink={g.displayIsSplitLink}
        mainBody={g.displayMainBody}
        replyText={g.displayReplyText}
      />
      <GateSpacingBox g={g} />
      {g.errorMessage === null ? null : (
        <p
          className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3.5 py-2.5 text-[12px] font-semibold text-[#b31623]"
          role="alert"
        >
          {g.errorMessage}
        </p>
      )}
      <PublishOutcomeBanner
        copiedLabel={g.copiedLabel}
        onCopyMain={g.onCopyMain}
        onCopyReply={g.onCopyReply}
        publishResult={g.publishResult}
        queueResult={g.queueResult}
      />
    </div>
  );
}

function GateDialogInner(props: StudioPublishGateDialogProps) {
  const g = useGateController(props);
  const onTrashAndClose = useCallback(() => {
    props.onTrashCurrent();
    props.onOpenChange(false);
  }, [props]);
  const estimatedCalls = g.displayReplyText.length > 0 ? 2 : 1;

  return (
    <DialogContent
      className="flex max-h-[min(90vh,820px)] w-[min(94vw,760px)] flex-col overflow-hidden rounded-[8px] border border-[#1e5bff] bg-[#f8fafc] p-0 text-[#0f172a]"
      data-testid="publish-gate-dialog"
    >
      <GateHeader />
      <GateBody g={g} props={props} />
      <GateFooter
        canShipOrQueue={g.evalState.canShipOrQueue}
        estimatedCalls={estimatedCalls}
        hasPostId={props.draft.postId !== null}
        onShip={g.onShipClick}
        onTrash={onTrashAndClose}
        shipPending={g.shipPending}
        xApiEnabled={props.xApiEnabled}
      />
    </DialogContent>
  );
}

export function StudioPublishGateDialog(props: StudioPublishGateDialogProps) {
  return (
    <Dialog onOpenChange={props.onOpenChange} open={props.open}>
      <DialogBackdrop />
      <DialogViewport className="fixed inset-0 z-50 flex items-center justify-center p-3">
        {props.open ? <GateDialogInner {...props} /> : null}
      </DialogViewport>
    </Dialog>
  );
}
