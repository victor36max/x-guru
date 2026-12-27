import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import { UnderTheHoodLinkBanner } from "../../components/algorithm-guardrail-cards";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type IntroVersionDto,
  type VaultLabPostDto,
  buildProfileAuditAgentPrompt,
  useAskAgent,
} from "../../lib";
import { AvatarFacePreview, PinnedIntroPreview, TopFiveFeedCohesion } from "./vault-profile-cards";
import { useVaultProfileState } from "./vault-profile-hooks";

function ProfileChecklistGrid({ s }: { readonly s: ReturnType<typeof useVaultProfileState> }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <CheckboxField
        checked={s.faceBigger}
        description="Portrait fills more space than background."
        label="Face bigger than background"
        onCheckedChange={s.onFaceToggle}
      />
      <CheckboxField
        checked={s.readerBenefit}
        description="States what stories, numbers, or charts visitors get."
        label="Bio states reader benefit"
        onCheckedChange={s.onBioBenefitToggle}
      />
      <CheckboxField
        checked={s.pinnedFourLines}
        description="4-line shop window pinned at top of profile."
        label="4-line intro pinned"
        onCheckedChange={s.onPinnedToggle}
      />
      <CheckboxField
        checked={s.topFiveMatch}
        description="Top 5 recent posts deliver on bio and pinned promise."
        label="Top 5 posts match the hook"
        onCheckedChange={s.onTopFiveToggle}
      />
    </div>
  );
}

function ProfileBioAuditField({ s }: { readonly s: ReturnType<typeof useVaultProfileState> }) {
  const bioIssues = s.result.bioLint?.issues ?? [];
  return (
    <>
      <Field className="space-y-1.5" name="vaultProfileBio">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Profile Bio (Reader-Benefit Audit)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={s.onBioChange}
          placeholder="Say what a stranger gets if they follow you; drop internal job titles…"
          rows={2}
          value={s.bio}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Detects corporate org-chart jargon and missing reader benefit automatically.
        </FieldDescription>
      </Field>
      {bioIssues.length === 0 ? null : (
        <ul className="space-y-1 rounded-[6px] border border-[#ffc20e] bg-[#fffbeb] p-3 text-[12px] font-medium text-[#b45309]">
          {bioIssues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function ProfileScanFooter({ s }: { readonly s: ReturnType<typeof useVaultProfileState> }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] pt-4">
      <FormStatusLine
        errorMessage={s.errorMessage}
        idleMessage="Save bio updates locally or run the server profile scan."
        savedMessage={s.savedMessage}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={s.isScanning} onClick={s.onRunScan}>
          {s.isScanning ? "Scanning…" : "Run 2-Second Profile Scan"}
        </Button>
        <Button className={BTN_PRIMARY} disabled={s.isSaving} onClick={s.onSaveBio}>
          {s.isSaving ? "Saving…" : "Save Bio & Avatar"}
        </Button>
      </div>
    </div>
  );
}

function ProfileHeaderBar({
  score,
  total,
  passed,
  onAuditWithAgent,
}: {
  readonly score: number;
  readonly total: number;
  readonly passed: boolean;
  readonly onAuditWithAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] pb-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          2-Second Profile Match Scanner (Ch 4)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Portrait face, reader-benefit bio, pinned 4 lines, and top 5 posts.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            passed
              ? "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-3 py-1 text-[12px] font-bold text-[#125c28]"
              : "tnum rounded-full border border-[#ffc20e] bg-[#fffbeb] px-3 py-1 text-[12px] font-bold text-[#b45309]"
          }
          data-testid="vault-profile-match-score"
        >
          {String(score)} / {String(total)} Match
        </span>
        <Button
          className={BTN_PRIMARY}
          data-testid="vault-profile-ask-agent-btn"
          onClick={onAuditWithAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Audit My Profile with Agent</span>
        </Button>
      </div>
    </div>
  );
}

interface VaultProfileSectionProps {
  readonly profile: AccountProfileDto;
  readonly pinnedIntro: IntroVersionDto | null;
  readonly recentPosts: readonly VaultLabPostDto[];
  readonly mutualCount?: number;
  readonly serverPinnedPostText?: string | null;
}

function ProfileGuardrailAlerts({
  result,
}: {
  readonly result: ReturnType<typeof useVaultProfileState>["result"];
}) {
  return (
    <>
      <UnderTheHoodLinkBanner linkScan={result.linkScan} surface="porcelain" />
      {result.mutualDensityWarning === null ? null : (
        <p
          className="rounded-[6px] border border-[#b45309] bg-[#fffbeb] px-3.5 py-2.5 text-[12px] font-medium text-[#92400e]"
          data-testid="profile-mutual-density-warning"
          role="alert"
        >
          {result.mutualDensityWarning}
        </p>
      )}
    </>
  );
}

export function VaultProfileSection(props: VaultProfileSectionProps) {
  const { profile, pinnedIntro, recentPosts } = props;
  const { askAgent } = useAskAgent();
  const s = useVaultProfileState(props);
  const handleAuditWithAgent = useCallback(() => {
    askAgent(
      buildProfileAuditAgentPrompt({
        handle: profile.handle,
        bio: s.bio,
        pinnedIntroId: pinnedIntro?.id ?? null,
        recentPostCount: recentPosts.length,
        matchScore: `${String(s.result.score)}/${String(s.result.total)}`,
      }),
    );
  }, [askAgent, pinnedIntro?.id, profile.handle, recentPosts.length, s.bio, s.result]);
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <ProfileHeaderBar
        onAuditWithAgent={handleAuditWithAgent}
        passed={s.result.passed}
        score={s.result.score}
        total={s.result.total}
      />
      <div className="mt-4 space-y-4">
        <ProfileGuardrailAlerts result={s.result} />
        <AvatarFacePreview
          avatarPath={s.avatarPath}
          avatarPreviewUrl={s.avatarPreviewUrl}
          handle={profile.handle}
          onAvatarPathChange={s.setAvatarPath}
          onFilesChange={s.onFilesChange}
          selectedFileName={s.selectedFileName}
        />
        <ProfileBioAuditField s={s} />
        <ProfileChecklistGrid s={s} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PinnedIntroPreview pinnedIntro={pinnedIntro} />
          <TopFiveFeedCohesion recentPosts={recentPosts} />
        </div>
        <ProfileScanFooter s={s} />
      </div>
    </section>
  );
}
