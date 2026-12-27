import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY } from "../../components/ui";
import type { AudienceCrmContactDto } from "../../lib";

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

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

export function RegularRow(p: {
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
