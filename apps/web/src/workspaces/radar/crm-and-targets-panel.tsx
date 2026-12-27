import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY, PORCELAIN_CARD } from "../../components/ui";
import {
  type AudienceCrmContactDto,
  type ReplyLogEntryDto,
  copyWithCallback,
  isSentHumanReply,
  queryKeys,
  recordZeroPitchDm,
} from "../../lib";
import { AddCrmContactForm, DailyTargetsCard } from "./daily-targets-card";

export interface CrmAndTargetsPanelProps {
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly regulars: readonly AudienceCrmContactDto[];
  readonly allContacts: readonly AudienceCrmContactDto[];
  readonly repliesToday: readonly ReplyLogEntryDto[];
  readonly nowMs: number;
  readonly onReplyToHandle: (handle: string, isMutual: boolean) => void;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function countWeeklyZeroPitchDms(
  contacts: readonly AudienceCrmContactDto[],
  nowMs: number,
): number {
  let count = 0;
  for (const contact of contacts) {
    if (contact.interactionsCount >= 2 && contact.lastZeroPitchDmAt !== null) {
      const dmMs = Date.parse(contact.lastZeroPitchDmAt);
      if (!Number.isNaN(dmMs) && nowMs - dmMs <= SEVEN_DAYS_MS) {
        count += 1;
      }
    }
  }
  return count;
}

function RegularRowHeader({
  contact,
  checkedInThisWeek,
}: {
  readonly contact: AudienceCrmContactDto;
  readonly checkedInThisWeek: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-bold text-[#0f172a]">@{contact.handle}</span>
        {contact.isMutual ? (
          <span className="rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1548cc]">
            4x Mutual (20 vs 5)
          </span>
        ) : null}
        {checkedInThisWeek ? (
          <span className="rounded-full border border-[#22b14c] bg-[#f0fdf4] px-2 py-0.5 text-[10px] font-bold text-[#14532d]">
            Checked in this week
          </span>
        ) : null}
      </div>
      <span className="tnum text-[11px] font-semibold text-[#475569]">
        {String(contact.interactionsCount)} replies
      </span>
    </div>
  );
}

function RegularRow(p: {
  readonly contact: AudienceCrmContactDto;
  readonly checkedInThisWeek: boolean;
  readonly isPending: boolean;
  readonly onCopyDm: (handle: string) => void;
  readonly onRecordDm: (handle: string) => void;
}) {
  const { onCopyDm, onRecordDm, contact } = p;
  const handleCopy = useCallback(() => {
    onCopyDm(contact.handle);
  }, [contact.handle, onCopyDm]);
  const handleRecord = useCallback(() => {
    onRecordDm(contact.handle);
  }, [contact.handle, onRecordDm]);
  return (
    <li
      className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
      data-agent-item={`crm_contact:${p.contact.id}`}
    >
      <RegularRowHeader checkedInThisWeek={p.checkedInThisWeek} contact={p.contact} />
      <p className="text-[12px] text-[#475569]">
        {p.contact.buildingWhatNotes.length > 0
          ? `Building: ${p.contact.buildingWhatNotes}`
          : "Ask what they are working on — want nothing."}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleCopy}>
          Copy Zero-Pitch DM
        </Button>
        <Button className={BTN_PRIMARY} disabled={p.isPending} onClick={handleRecord}>
          Log Zero-Pitch Check-In
        </Button>
      </div>
    </li>
  );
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
  const repliedHandleSet = useMemo(() => {
    const handles = new Set<string>();
    for (const reply of p.repliesToday) {
      if (isSentHumanReply(reply)) {
        handles.add(reply.targetHandle.toLowerCase());
      }
    }
    return handles;
  }, [p.repliesToday]);

  return (
    <div className="space-y-5">
      <DailyTargetsCard
        dailyTargets={p.dailyTargets}
        onReplyToHandle={p.onReplyToHandle}
        repliedHandleSet={repliedHandleSet}
      />
      <AudienceCrmSection allContacts={p.allContacts} nowMs={p.nowMs} regulars={p.regulars} />
    </div>
  );
}
