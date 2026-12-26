import { useMutation, useQueryClient } from "@tanstack/react-query";
import { lintProfileBio } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type ConversionsResponseDto,
  type IntroVersionDto,
  type VaultLabPostDto,
  logConversion,
  queryKeys,
} from "../../lib";

function ProfileProductFunnelCard({
  profile,
  pinnedIntro,
  posts,
}: {
  readonly profile: AccountProfileDto;
  readonly pinnedIntro: IntroVersionDto | null;
  readonly posts: readonly VaultLabPostDto[];
}) {
  const bioAudit = useMemo(() => lintProfileBio(profile.bio), [profile.bio]);
  const mainPostLinksCount = useMemo(
    () => posts.filter((p) => /https?:\/\//iu.test(p.body)).length,
    [posts],
  );
  return (
    <section className={`${PORCELAIN_CARD} space-y-3 p-5`}>
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        Profile-to-Product Funnel Auditor (Ch 17 &amp; Ch 24)
      </h2>
      <ul className="space-y-2 text-[13px]">
        <li className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
          <span className="font-bold text-[#0f172a]">1-Sentence Bio Clarity: </span>
          <span className={bioAudit.hasReaderBenefit ? "text-[#125c28]" : "text-[#b45309]"}>
            {bioAudit.hasReaderBenefit ? "Reader benefit present" : "Needs explicit reader benefit"}
          </span>
        </li>
        <li className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
          <span className="font-bold text-[#0f172a]">Pinned 4-Line Shop Window: </span>
          <span className={pinnedIntro === null ? "text-[#b45309]" : "text-[#125c28]"}>
            {pinnedIntro === null ? "Pin your 4-line intro in Studio" : "Pinned intro active"}
          </span>
        </li>
        <li className="rounded-[6px] border border-[#cbd5e1] bg-white p-3">
          <span className="font-bold text-[#0f172a]">External Links in Replies Only: </span>
          <span className={mainPostLinksCount === 0 ? "text-[#125c28]" : "text-[#b31623]"}>
            {mainPostLinksCount === 0
              ? "Clean — 0 published main posts contain external links"
              : `${String(mainPostLinksCount)} published post(s) put links in the main body`}
          </span>
        </li>
      </ul>
    </section>
  );
}

function useConversionFields() {
  const [destUrl, setDestUrl] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [clicks, setClicks] = useState("0");
  const [signups, setSignups] = useState("0");
  const [revenueUsd, setRevenueUsd] = useState("0");
  const [notes, setNotes] = useState("");
  const reset = useCallback(() => {
    setDestUrl("");
    setUtmCampaign("");
    setClicks("0");
    setSignups("0");
    setRevenueUsd("0");
    setNotes("");
  }, []);
  return {
    destUrl,
    setDestUrl,
    utmCampaign,
    setUtmCampaign,
    clicks,
    setClicks,
    signups,
    setSignups,
    revenueUsd,
    setRevenueUsd,
    notes,
    setNotes,
    reset,
  };
}

function useConversionFormState() {
  const queryClient = useQueryClient();
  const f = useConversionFields();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const logMutation = useMutation({
    mutationFn: () =>
      logConversion({
        destinationUrl: f.destUrl.trim(),
        utmCampaign: f.utmCampaign.trim().length > 0 ? f.utmCampaign.trim() : null,
        clicks: Math.max(0, Number(f.clicks) || 0),
        signups: Math.max(0, Number(f.signups) || 0),
        revenueUsd: Math.max(0, Number(f.revenueUsd) || 0),
        notes: f.notes.trim().length > 0 ? f.notes.trim() : null,
      }),
    onSuccess: () => {
      f.reset();
      setSavedMsg("Logged off-platform UTM/conversion entry.");
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.conversions });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Could not log conversion.");
    },
  });
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (f.destUrl.trim().length === 0) {
        setErrorMsg("Destination URL is required.");
        return;
      }
      logMutation.mutate();
    },
    [f.destUrl, logMutation],
  );
  return { ...f, savedMsg, errorMsg, isPending: logMutation.isPending, onSubmit };
}

function ConversionNumericRow({ f }: { readonly f: ReturnType<typeof useConversionFormState> }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      <Field className="space-y-1" name="convClicks">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Clicks</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setClicks}
          type="number"
          value={f.clicks}
        />
      </Field>
      <Field className="space-y-1" name="convSignups">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Signups</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setSignups}
          type="number"
          value={f.signups}
        />
      </Field>
      <Field className="space-y-1" name="convRevenue">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Revenue ($)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={f.setRevenueUsd}
          step="0.01"
          type="number"
          value={f.revenueUsd}
        />
      </Field>
    </div>
  );
}

function ConversionInputFields({ f }: { readonly f: ReturnType<typeof useConversionFormState> }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field className="space-y-1" name="convUrl">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Destination URL</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={f.setDestUrl}
            placeholder="https://example.com"
            required
            value={f.destUrl}
          />
        </Field>
        <Field className="space-y-1" name="convUtm">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>UTM Campaign</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={f.setUtmCampaign}
            placeholder="bio-funnel-q1"
            value={f.utmCampaign}
          />
        </Field>
      </div>
      <ConversionNumericRow f={f} />
      <Field className="space-y-1" name="convNotes">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Notes (optional)</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={f.setNotes}
          placeholder="Reply #1 link under pinned intro"
          value={f.notes}
        />
      </Field>
    </>
  );
}

function ConversionsLogCard({
  conversionsData,
}: {
  readonly conversionsData: ConversionsResponseDto;
}) {
  const f = useConversionFormState();
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        Off-Platform UTM &amp; Conversion Log ({String(conversionsData.conversions.length)})
      </h2>
      <form className="space-y-3" onSubmit={f.onSubmit}>
        <ConversionInputFields f={f} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FormStatusLine
            errorMessage={f.errorMsg}
            idleMessage="Track bio clicks, signups & off-platform revenue."
            savedMessage={f.savedMsg}
          />
          <Button className={BTN_PRIMARY} disabled={f.isPending} type="submit">
            {f.isPending ? "Logging…" : "Log Conversion"}
          </Button>
        </div>
      </form>
      {conversionsData.conversions.length === 0 ? null : (
        <ul className="space-y-1.5 text-[12px]" data-testid="conversions-list">
          {conversionsData.conversions.slice(0, 5).map((conv) => (
            <li
              key={conv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2"
            >
              <span className="truncate font-semibold text-[#0f172a]">
                {conv.destinationUrl}
                {conv.utmCampaign === null ? "" : ` (${conv.utmCampaign})`}
              </span>
              <span className="tnum text-[#475569]">
                {String(conv.clicks)} clicks · {String(conv.signups)} signups · $
                {conv.revenueUsd.toFixed(0)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LabProfileFunnelAndConversions({
  profile,
  pinnedIntro,
  posts,
  conversionsData,
}: {
  readonly profile: AccountProfileDto;
  readonly pinnedIntro: IntroVersionDto | null;
  readonly posts: readonly VaultLabPostDto[];
  readonly conversionsData: ConversionsResponseDto;
}) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <ProfileProductFunnelCard pinnedIntro={pinnedIntro} posts={posts} profile={profile} />
      <ConversionsLogCard conversionsData={conversionsData} />
    </div>
  );
}
