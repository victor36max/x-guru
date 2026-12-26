import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ACCOUNT_STAGES, type AccountStage, PLAN_TIERS, type PlanTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
} from "../../components/ui";
import {
  type AccountProfileDto,
  formatPlanLabel,
  formatStageLabel,
  patchProfile,
  queryKeys,
} from "../../lib";

const PLAN_ITEMS = PLAN_TIERS.map((tier) => ({ value: tier, label: formatPlanLabel(tier) }));
const STAGE_ITEMS = ACCOUNT_STAGES.map((stage) => ({
  value: stage,
  label: formatStageLabel(stage),
}));
const isPlanTier = (v: string): v is PlanTier => (PLAN_TIERS as readonly string[]).includes(v);
const isAccountStage = (v: string): v is AccountStage =>
  (ACCOUNT_STAGES as readonly string[]).includes(v);

interface IdentityRowProps {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly currentStage: AccountStage;
  readonly onHandleChange: (v: string) => void;
  readonly onPlanChange: (v: string | null) => void;
  readonly onStageChange: (v: string | null) => void;
}

function IdentityRow(p: IdentityRowProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Field className="space-y-1.5" name="handle">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>X Handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onHandleChange}
          placeholder="victor36max_"
          value={p.handle}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Stored without the leading @ symbol.
        </FieldDescription>
      </Field>
      <SelectField
        description="Plan-adjusted median views baseline (Ch 24 & 26)."
        items={PLAN_ITEMS}
        label="X Plan Tier"
        onValueChange={p.onPlanChange}
        value={p.planTier}
      />
      <SelectField
        description="Controls progressive emphasis across workspaces."
        items={STAGE_ITEMS}
        label="Growth Stage"
        onValueChange={p.onStageChange}
        value={p.currentStage}
      />
    </div>
  );
}

interface FollowersRowProps {
  readonly followerCount: string;
  readonly verifiedFollowerCount: string;
  readonly onFollowerChange: (v: string) => void;
  readonly onVerifiedChange: (v: string) => void;
}

function FollowersRow(p: FollowersRowProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field className="space-y-1.5" name="followerCount">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Total Followers</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onFollowerChange}
          type="number"
          value={p.followerCount}
        />
      </Field>
      <Field className="space-y-1.5" name="verifiedFollowerCount">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Verified Followers</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={p.onVerifiedChange}
          type="number"
          value={p.verifiedFollowerCount}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Tracked toward the 500 verified followers Creator Studio bar.
        </FieldDescription>
      </Field>
    </div>
  );
}

interface BioAnchorProps {
  readonly bio: string;
  readonly offlineAnchor: string;
  readonly onBioChange: (v: string) => void;
  readonly onAnchorChange: (v: string) => void;
}

function BioAndAnchorInputs(p: BioAnchorProps) {
  return (
    <>
      <Field className="space-y-1.5" name="bio">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Profile Bio</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={p.onBioChange}
          placeholder="State what a stranger gets if they follow you…"
          rows={2}
          value={p.bio}
        />
      </Field>
      <Field className="space-y-1.5" name="offlineAnchor">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Offline Grounding Anchor (Ch 18)</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={p.onAnchorChange}
          placeholder="e.g., After 60 minutes, close X and walk outside."
          rows={2}
          value={p.offlineAnchor}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Displayed at the close of every 60-minute sprint to stop impression addiction.
        </FieldDescription>
      </Field>
    </>
  );
}

function useProfileDraft(profile: AccountProfileDto) {
  const [handle, setHandle] = useState(profile.handle);
  const [planTier, setPlanTier] = useState<PlanTier>(profile.planTier);
  const [currentStage, setCurrentStage] = useState<AccountStage>(profile.currentStage);
  const [followerCount, setFollowerCount] = useState(String(profile.followerCount));
  const [verifiedFollowerCount, setVerifiedFollowerCount] = useState(
    String(profile.verifiedFollowerCount),
  );
  const [bio, setBio] = useState(profile.bio);
  const [offlineAnchor, setOfflineAnchor] = useState(profile.offlineAnchor);
  const onPlanChange = useCallback((next: string | null) => {
    if (next !== null && isPlanTier(next)) {
      setPlanTier(next);
    }
  }, []);
  const onStageChange = useCallback((next: string | null) => {
    if (next !== null && isAccountStage(next)) {
      setCurrentStage(next);
    }
  }, []);
  return {
    handle,
    setHandle,
    planTier,
    currentStage,
    followerCount,
    setFollowerCount,
    verifiedFollowerCount,
    setVerifiedFollowerCount,
    bio,
    setBio,
    offlineAnchor,
    setOfflineAnchor,
    onPlanChange,
    onStageChange,
  };
}

function useProfileSave(d: ReturnType<typeof useProfileDraft>) {
  const queryClient = useQueryClient();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: patchProfile,
    onSuccess: () => {
      setSavedNotice("Account profile and offline grounding anchor saved.");
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setSavedNotice(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save profile.");
    },
  });
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const followers = Number(d.followerCount);
      const verified = Number(d.verifiedFollowerCount);
      if (
        !Number.isFinite(followers) ||
        followers < 0 ||
        !Number.isFinite(verified) ||
        verified < 0
      ) {
        setErrorMessage("Follower counts must be non-negative numbers.");
        return;
      }
      setErrorMessage(null);
      setSavedNotice(null);
      mutation.mutate({
        handle: d.handle.trim().replace(/^@+/u, ""),
        planTier: d.planTier,
        currentStage: d.currentStage,
        followerCount: Math.floor(followers),
        verifiedFollowerCount: Math.floor(verified),
        bio: d.bio.trim(),
        offlineAnchor: d.offlineAnchor.trim(),
      });
    },
    [d, mutation],
  );
  return { savedNotice, errorMessage, isPending: mutation.isPending, onSubmit };
}

export function SettingsProfileSection({ profile }: { readonly profile: AccountProfileDto }) {
  const d = useProfileDraft(profile);
  const s = useProfileSave(d);
  return (
    <form className={PORCELAIN_CARD} noValidate onSubmit={s.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Account Profile &amp; Offline Anchor
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Local account metadata stored in SQLite WAL.
        </p>
      </div>
      <div className="space-y-4 p-5">
        <IdentityRow
          currentStage={d.currentStage}
          handle={d.handle}
          onHandleChange={d.setHandle}
          onPlanChange={d.onPlanChange}
          onStageChange={d.onStageChange}
          planTier={d.planTier}
        />
        <FollowersRow
          followerCount={d.followerCount}
          onFollowerChange={d.setFollowerCount}
          onVerifiedChange={d.setVerifiedFollowerCount}
          verifiedFollowerCount={d.verifiedFollowerCount}
        />
        <BioAndAnchorInputs
          bio={d.bio}
          offlineAnchor={d.offlineAnchor}
          onAnchorChange={d.setOfflineAnchor}
          onBioChange={d.setBio}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={s.errorMessage}
          idleMessage="Changes persist immediately to SQLite."
          savedMessage={s.savedNotice}
        />
        <Button className={BTN_PRIMARY} disabled={s.isPending} type="submit">
          {s.isPending ? "Saving…" : "Save Profile & Anchor"}
        </Button>
      </div>
    </form>
  );
}
