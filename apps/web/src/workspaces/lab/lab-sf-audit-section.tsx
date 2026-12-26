import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type StrangerAuditSummary, auditStrangerPosts } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { type VaultLabPostDto, importXAnalyticsCsv, queryKeys, splitPastedPosts } from "../../lib";

function SfSummaryTiles({ sfAudit }: { readonly sfAudit: StrangerAuditSummary }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      <div className="rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-3">
        <p className="text-[11px] font-semibold text-[#125c28]">S · Stranger</p>
        <p className="tnum text-[20px] font-bold text-[#125c28]" data-testid="lab-sf-s-count">
          {String(sfAudit.strangerCount)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3">
        <p className="text-[11px] font-semibold text-[#b31623]">F · Insider</p>
        <p className="tnum text-[20px] font-bold text-[#b31623]" data-testid="lab-sf-f-count">
          {String(sfAudit.friendCount)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
        <p className="text-[11px] font-semibold text-[#475569]">Stranger %</p>
        <p className="tnum text-[20px] font-bold text-[#0f172a]">
          {String(Math.round(sfAudit.strangerRatio * 100))}%
        </p>
      </div>
    </div>
  );
}

function SfAuditItemsList({ sfAudit }: { readonly sfAudit: StrangerAuditSummary }) {
  if (sfAudit.results.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[12px] text-[#475569]">
        No posts available yet. Paste up to 10 posts above or import an X Analytics CSV.
      </p>
    );
  }
  return (
    <ul className="max-h-56 space-y-2 overflow-y-auto">
      {sfAudit.results.map((item, idx) => (
        <li
          key={`${item.firstLine}-${String(idx)}`}
          className="flex items-start justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 text-[12px]"
        >
          <span className="truncate font-medium text-[#0f172a]">{item.firstLine}</span>
          <span
            className={
              item.grade === "S"
                ? "shrink-0 rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 font-bold text-[#125c28]"
                : "shrink-0 rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2 py-0.5 font-bold text-[#b31623]"
            }
          >
            {item.grade}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SfAuditorCard({ posts }: { readonly posts: readonly VaultLabPostDto[] }) {
  const [pastedText, setPastedText] = useState("");
  const auditedInputs = useMemo(() => {
    const pasted = splitPastedPosts(pastedText);
    return pasted.length > 0 ? pasted : posts.slice(0, 10).map((p) => p.body);
  }, [pastedText, posts]);
  const sfAudit = useMemo(() => auditStrangerPosts(auditedInputs), [auditedInputs]);

  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          S vs. F Stranger Auditor (Ch 1 · Last 10 Posts)
        </h3>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Audits published posts or pasted lines offline.
        </p>
      </div>
      <Field className="space-y-1.5" name="labSfPaste">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Paste Posts to Audit (optional override)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={setPastedText}
          placeholder="Separate posts with a blank line to grade S vs F…"
          rows={3}
          value={pastedText}
        />
      </Field>
      <SfSummaryTiles sfAudit={sfAudit} />
      <SfAuditItemsList sfAudit={sfAudit} />
    </section>
  );
}

function useCsvImportControls() {
  const queryClient = useQueryClient();
  const [csvText, setCsvText] = useState("");
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const importMutation = useMutation({
    mutationFn: importXAnalyticsCsv,
    onSuccess: (res) => {
      setImportMsg(
        `Imported ${String(res.importedCount)} new and updated ${String(res.updatedCount)} posts (${String(res.skippedRepliesCount)} replies skipped).`,
      );
      setImportErr(null);
      setCsvText("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.batches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.postsPublished });
      void queryClient.invalidateQueries({ queryKey: queryKeys.matrix });
    },
    onError: (err) => {
      setImportErr(err instanceof Error ? err.message : "Could not parse X Analytics CSV.");
    },
  });
  const onImportSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (csvText.trim().length === 0) {
        setImportErr("Paste X Analytics CSV rows before importing.");
        return;
      }
      importMutation.mutate(csvText.trim());
    },
    [csvText, importMutation],
  );
  return {
    csvText,
    setCsvText,
    importMsg,
    importErr,
    isPending: importMutation.isPending,
    onImportSubmit,
  };
}

function CsvImportCard() {
  const c = useCsvImportControls();
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Offline X Analytics CSV Import (X API OFF Ready)
        </h3>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Import exported X Analytics CSV into SQLite with zero X API spend.
        </p>
      </div>
      <form className="space-y-3" onSubmit={c.onImportSubmit}>
        <Field className="space-y-1.5" name="labCsvImport">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>X Analytics CSV Text</FieldLabel>
          <Textarea
            className={PORCELAIN_TEXTAREA}
            onValueChange={c.setCsvText}
            placeholder="Post id,Date,Post text,Impressions,Likes,Engagements,Bookmarks,Replies,Reposts,New follows"
            rows={5}
            value={c.csvText}
          />
          <FieldDescription className={FIELD_DESC_PORCELAIN}>
            Replies are skipped automatically.
          </FieldDescription>
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FormStatusLine
            errorMessage={c.importErr}
            idleMessage="Runs 100% locally in SQLite WAL."
            savedMessage={c.importMsg}
          />
          <Button className={BTN_PRIMARY} disabled={c.isPending} type="submit">
            {c.isPending ? "Importing…" : "Import CSV to Lab"}
          </Button>
        </div>
      </form>
    </section>
  );
}

export function LabSfAuditAndCsvGrid({ posts }: { readonly posts: readonly VaultLabPostDto[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <SfAuditorCard posts={posts} />
      <CsvImportCard />
    </div>
  );
}
