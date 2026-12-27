import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  SWITCH_THUMB,
  SWITCH_TRACK,
} from "../../components/ui";
import {
  type PiImportPreviewDto,
  type PiImportResultDto,
  aiQueryKeys,
  executePiImport,
  fetchPiImportPreview,
  invalidateAiProviderQueries,
} from "../../lib";

function formatPiImportSummary(result: PiImportResultDto): string {
  const imported = [...result.importedCredentials, ...result.importedCustomProviders];
  const skipped = [...result.skippedCredentials, ...result.skippedCustomProviders];
  const parts: string[] = [];
  if (imported.length > 0) {
    parts.push(`Imported: ${imported.join(", ")}`);
  }
  if (skipped.length > 0) {
    parts.push(`Skipped existing: ${skipped.join(", ")}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No new Pi providers were imported.";
}

function PiDetectedBadges({ preview }: { readonly preview: PiImportPreviewDto }) {
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {preview.credentials.map((cred) => (
        <span
          key={`cred-${cred.providerId}`}
          className="rounded-full border border-[#36497a] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#dbe4f5]"
        >
          {cred.providerId} ({cred.type === "oauth" ? "OAuth" : "API Key"})
        </span>
      ))}
      {preview.customProviders.map((cp) => (
        <span
          key={`custom-${cp.providerId}`}
          className="rounded-full border border-[#ffc20e] bg-[#2a210c] px-2.5 py-0.5 text-[11px] font-semibold text-[#fde68a]"
        >
          {cp.name} (Custom)
        </span>
      ))}
    </div>
  );
}

function PiImportModalList({ preview }: { readonly preview: PiImportPreviewDto }) {
  return (
    <ul className="mt-3 space-y-1 rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#0f172a]">
      {preview.credentials.map((cred) => (
        <li key={`modal-cred-${cred.providerId}`} className="flex justify-between gap-2">
          <span className="font-semibold">{cred.providerId}</span>
          <span className="text-[#475569]">
            {cred.type === "oauth" ? "OAuth subscription" : "API key"}
            {cred.alreadyExists ? " · already configured" : ""}
          </span>
        </li>
      ))}
      {preview.customProviders.map((cp) => (
        <li key={`modal-custom-${cp.providerId}`} className="flex justify-between gap-2">
          <span className="font-semibold">{cp.name}</span>
          <span className="text-[#475569]">
            Custom ({String(cp.modelCount)} models)
            {cp.alreadyExists ? " · already configured" : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface PiImportConfirmDialogProps {
  readonly preview: PiImportPreviewDto;
  readonly open: boolean;
  readonly overwrite: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOverwriteChange: (checked: boolean) => void;
  readonly onConfirm: () => Promise<void>;
}

function PiImportDialogActions(
  p: Pick<PiImportConfirmDialogProps, "errorMessage" | "isPending" | "onConfirm">,
) {
  return (
    <>
      {p.errorMessage === null ? null : (
        <p
          className="mt-3 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[12px] font-semibold text-[#991b1b]"
          data-testid="pi-import-modal-error"
          role="alert"
        >
          {p.errorMessage}
        </p>
      )}
      <div className="mt-5 flex items-center justify-end gap-2">
        <AlertDialogClose className={BTN_PORCELAIN_SECONDARY}>Cancel</AlertDialogClose>
        <AlertDialogClose
          action={p.onConfirm}
          className={BTN_PRIMARY}
          data-agent-confirm="Imports credentials and custom providers from ~/.pi/agent into X-Guru"
          value="confirm"
        >
          {p.isPending ? "Importing…" : "Confirm Import"}
        </AlertDialogClose>
      </div>
    </>
  );
}

function PiImportConfirmDialog(p: PiImportConfirmDialogProps) {
  return (
    <AlertDialog open={p.open} onOpenChange={p.onOpenChange}>
      <AlertDialogTrigger className={BTN_PRIMARY}>
        Import providers from Pi (~/.pi/agent)
      </AlertDialogTrigger>
      <AlertDialogBackdrop className="fixed inset-0 bg-[#080e24]/75" />
      <AlertDialogContent className="w-[min(92vw,480px)] rounded-[8px] border border-[#1e5bff] bg-[#f8fafc] p-5 text-[#0f172a]">
        <AlertDialogTitle className="text-[16px] font-bold text-[#0f172a]">
          Import providers from Pi (~/.pi/agent)?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-1.5 text-[13px] text-[#475569]">
          X-Guru will copy the selected credentials and custom provider definitions directly on disk
          from your Pi agent directory into X-Guru&apos;s local data folder.
        </AlertDialogDescription>
        <PiImportModalList preview={p.preview} />
        <Field className="mt-3.5 flex items-center gap-2.5">
          <Switch
            checked={p.overwrite}
            className={SWITCH_TRACK}
            onCheckedChange={p.onOverwriteChange}
          >
            <SwitchThumb className={SWITCH_THUMB} />
          </Switch>
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>
            Overwrite existing X-Guru credentials and custom providers
          </FieldLabel>
        </Field>
        <PiImportDialogActions
          errorMessage={p.errorMessage}
          isPending={p.isPending}
          onConfirm={p.onConfirm}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function usePiImportState() {
  const queryClient = useQueryClient();
  const [overwrite, setOverwrite] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const previewQuery = useQuery({
    queryKey: aiQueryKeys.piImportPreview,
    queryFn: fetchPiImportPreview,
    staleTime: 30_000,
  });
  const importMutation = useMutation({
    mutationFn: (shouldOverwrite: boolean) => executePiImport({ overwrite: shouldOverwrite }),
    onSuccess: (result) => {
      setDialogOpen(false);
      setErrorMessage(null);
      setFeedback(formatPiImportSummary(result));
      invalidateAiProviderQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: aiQueryKeys.piImportPreview });
    },
    onError: (err) => {
      setFeedback(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not import Pi providers.");
    },
  });
  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setDialogOpen(nextOpen);
    if (nextOpen) {
      setErrorMessage(null);
    }
  }, []);
  const onConfirm = useCallback(async () => {
    setErrorMessage(null);
    await importMutation.mutateAsync(overwrite);
  }, [importMutation, overwrite]);

  return {
    preview: previewQuery.data,
    overwrite,
    setOverwrite,
    dialogOpen,
    handleOpenChange,
    feedback,
    errorMessage,
    isPending: importMutation.isPending,
    onConfirm,
  };
}

export function AiPiImportBanner() {
  const s = usePiImportState();
  if (
    s.preview === undefined ||
    !s.preview.available ||
    (s.preview.credentials.length === 0 && s.preview.customProviders.length === 0)
  ) {
    return null;
  }

  return (
    <div
      className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-4 px-5 py-4`}
      data-testid="pi-import-banner"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-[14px] font-bold text-white">Pi providers detected in ~/.pi/agent</h3>
        <p className="text-[12px] text-[#94a3b8]">
          Opt in to copy these provider entries locally into X-Guru. Tokens stay on disk and are
          never sent to the browser.
        </p>
        <PiDetectedBadges preview={s.preview} />
        {s.feedback === null ? null : (
          <output className="block pt-1 text-[12px] font-semibold text-[#86efac]">
            {s.feedback}
          </output>
        )}
        {s.errorMessage === null || s.dialogOpen ? null : (
          <p className="pt-1 text-[12px] font-semibold text-[#fcc2c7]" role="alert">
            {s.errorMessage}
          </p>
        )}
      </div>
      <PiImportConfirmDialog
        errorMessage={s.errorMessage}
        isPending={s.isPending}
        onConfirm={s.onConfirm}
        onOpenChange={s.handleOpenChange}
        onOverwriteChange={s.setOverwrite}
        open={s.dialogOpen}
        overwrite={s.overwrite}
        preview={s.preview}
      />
    </div>
  );
}
