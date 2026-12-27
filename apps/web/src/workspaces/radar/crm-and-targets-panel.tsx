import { type MutualCircleEvaluation, evaluateMutualCircle } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { CircleOfFiftyCard } from "../../components/algorithm-guardrail-cards";
import { BTN_PORCELAIN_SECONDARY, PORCELAIN_CARD } from "../../components/ui";
import {
  type AudienceCrmContactDto,
  type ReplyLogEntryDto,
  copyWithCallback,
  isSentHumanReply,
  queryKeys,
  recordZeroPitchDm,
} from "../../lib";
import { RegularRow, SEVEN_DAYS_MS, countWeeklyZeroPitchDms } from "./crm-regular-row";
import { AddCrmContactForm, DailyTargetsCard } from "./daily-targets-card";

export { countWeeklyZeroPitchDms };

export interface CrmAndTargetsPanelProps {
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly regulars: readonly AudienceCrmContactDto[];
  readonly allContacts: readonly AudienceCrmContactDto[];
  readonly mutualCircle?: MutualCircleEvaluation;
  readonly repliesToday: readonly ReplyLogEntryDto[];
  readonly nowMs: number;
  readonly onReplyToHandle: (handle: string, isMutual: boolean) => void;
}

function AudienceCrmList(p: {
  readonly visibleRegulars: readonly AudienceCrmContactDto[];
  readonly nowMs: number;
  readonly dmPending: boolean;
  readonly onCopyDm: (handle: string) => void;
  readonly onRecordDm: (handle: string) => void;
}) {
  if (p.visibleRegulars.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#475569]">
        No recurring regulars yet. Log 2+ replies with the same person or add a regular below to
        track zero-pitch weekly check-ins.
      </p>
    );
  }
  return (
    <ul className="space-y-2" data-testid="audience-crm-list">
      {p.visibleRegulars.map((contact) => {
        const dmMs =
          contact.lastZeroPitchDmAt === null ? Number.NaN : Date.parse(contact.lastZeroPitchDmAt);
        const checkedInThisWeek = !Number.isNaN(dmMs) && p.nowMs - dmMs <= SEVEN_DAYS_MS;
        return (
          <RegularRow
            key={contact.id}
            checkedInThisWeek={checkedInThisWeek}
            contact={contact}
            isPending={p.dmPending}
            onCopyDm={p.onCopyDm}
            onRecordDm={p.onRecordDm}
          />
        );
      })}
    </ul>
  );
}

function AudienceCrmHeader({ weeklyRegularsDone }: { readonly weeklyRegularsDone: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#cbd5e1] pb-2.5">
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Weekly 3-Regulars CRM (&ldquo;Names, Not Views&rdquo;)
        </h3>
        <p className="text-[12px] text-[#475569]">
          Once a week: write to 3 recurring regulars. Ask what they are working on. Want nothing.
        </p>
      </div>
      <span
        className="tnum rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2.5 py-0.5 text-[12px] font-bold text-[#1548cc]"
        data-testid="weekly-regulars-progress"
      >
        {String(weeklyRegularsDone)} / 3 this week
      </span>
    </div>
  );
}

function useZeroPitchDmMutation(
  onSaved: (m: string | null) => void,
  onError: (m: string | null) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recordZeroPitchDm,
    onSuccess: (res) => {
      onError(null);
      onSaved(`Logged weekly zero-pitch check-in with @${res.contact.handle}. Want nothing.`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not log zero-pitch check-in.");
    },
  });
}

interface AudienceCrmSectionProps {
  readonly regulars: readonly AudienceCrmContactDto[];
  readonly allContacts: readonly AudienceCrmContactDto[];
  readonly nowMs: number;
}

function useAudienceCrmController(
  regulars: readonly AudienceCrmContactDto[],
  allContacts: readonly AudienceCrmContactDto[],
  nowMs: number,
) {
  const [showAllContacts, setShowAllContacts] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const contactsPool = allContacts.length > 0 ? allContacts : regulars;
  const weeklyRegularsDone = useMemo(
    () => countWeeklyZeroPitchDms(regulars, nowMs),
    [nowMs, regulars],
  );
  const dmMutation = useZeroPitchDmMutation(setSavedMessage, setErrorMessage);
  const onToggleAll = useCallback(() => {
    setShowAllContacts((prev) => !prev);
  }, []);
  const onCopyDm = useCallback((handle: string) => {
    const dmText = `Hey @${handle} — saw your posts around a few times. What are you working on these days?`;
    copyWithCallback(dmText, (copied) => {
      setErrorMessage(null);
      setSavedMessage(
        copied
          ? `Copied zero-pitch check-in for @${handle}. Send manually on X.`
          : `Zero-pitch draft for @${handle}: "${dmText}"`,
      );
    });
  }, []);
  const onRecordDm = useCallback(
    (handle: string) => {
      dmMutation.mutate(handle);
    },
    [dmMutation],
  );
  return {
    showAllContacts,
    savedMessage,
    setSavedMessage,
    errorMessage,
    setErrorMessage,
    contactsPool,
    weeklyRegularsDone,
    dmPending: dmMutation.isPending,
    onToggleAll,
    onCopyDm,
    onRecordDm,
  };
}

function AudienceCrmSection({ regulars, allContacts, nowMs }: AudienceCrmSectionProps) {
  const s = useAudienceCrmController(regulars, allContacts, nowMs);
  return (
    <section
      aria-label="Weekly 3-regulars Audience CRM"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="audience-crm-card"
    >
      <AudienceCrmHeader weeklyRegularsDone={s.weeklyRegularsDone} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#475569]">
          {s.showAllContacts
            ? `Showing all ${String(s.contactsPool.length)} saved people`
            : `${String(regulars.length)} recurring regulars (>=2 replies)`}
        </span>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={s.onToggleAll}>
          {s.showAllContacts ? "Show Regulars Only" : "Show All People"}
        </Button>
      </div>
      <AudienceCrmList
        dmPending={s.dmPending}
        nowMs={nowMs}
        onCopyDm={s.onCopyDm}
        onRecordDm={s.onRecordDm}
        visibleRegulars={s.showAllContacts ? s.contactsPool : regulars}
      />
      <AddCrmContactForm
        errorMessage={s.errorMessage}
        onError={s.setErrorMessage}
        onSaved={s.setSavedMessage}
        savedMessage={s.savedMessage}
      />
    </section>
  );
}

export function CrmAndTargetsPanel(p: CrmAndTargetsPanelProps) {
  const repliedHandleSet = useMemo(
    () =>
      new Set(
        p.repliesToday
          .filter((reply) => isSentHumanReply(reply))
          .map((reply) => reply.targetHandle.toLowerCase()),
      ),
    [p.repliesToday],
  );
  const effectiveMutualCircle = useMemo(
    () =>
      p.mutualCircle ??
      evaluateMutualCircle({ mutualCount: p.allContacts.filter((c) => c.isMutual).length }),
    [p.allContacts, p.mutualCircle],
  );
  return (
    <div className="space-y-5">
      <CircleOfFiftyCard mutualCircle={effectiveMutualCircle} surface="porcelain" />
      <DailyTargetsCard
        dailyTargets={p.dailyTargets}
        onReplyToHandle={p.onReplyToHandle}
        repliedHandleSet={repliedHandleSet}
      />
      <AudienceCrmSection allContacts={p.allContacts} nowMs={p.nowMs} regulars={p.regulars} />
    </div>
  );
}
