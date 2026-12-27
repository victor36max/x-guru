import { scanBioAndPinnedLinks } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useMemo } from "react";
import { STAGE_METADATA, type StageMetadata, formatHandle } from "../lib";
import { UnderTheHoodLinkBanner } from "./algorithm-guardrail-cards";
import {
  type SyncedOnboardingSnapshot,
  formatSfRatioLabel,
  formatVerifiedBadge,
} from "./onboarding-gate-helpers";
import { ArrowRightIcon, BTN_PRIMARY, BTN_SECONDARY, ENAMEL_CARD } from "./ui";

interface OnboardingSnapshotCardProps {
  readonly snapshot: SyncedOnboardingSnapshot;
  readonly onContinueStep2: () => void;
  readonly onEnterCockpit: () => void;
  readonly onEditCredentials: () => void;
}

function SnapshotMetricTile({
  label,
  value,
  subtext,
}: {
  readonly label: string;
  readonly value: string;
  readonly subtext: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        {label}
      </p>
      <p className="tnum mt-1 text-[18px] font-bold text-[#f8fafc]">{value}</p>
      <p className="tnum mt-0.5 text-[11px] text-[#94a3b8]">{subtext}</p>
    </div>
  );
}

function SnapshotHeader({
  snapshot,
  meta,
  onEditCredentials,
}: {
  readonly snapshot: SyncedOnboardingSnapshot;
  readonly meta: StageMetadata;
  readonly onEditCredentials: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#24345e] pb-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#7ede99]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#22b14c]" />
            Live X Profile Synced
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1e5bff] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#bfdbfe]"
            data-testid="onboarding-stage-diagnosis"
          >
            {meta.badge} · {meta.title}
          </span>
        </div>
        <h2 className="text-[18px] font-bold text-white">
          {formatHandle(snapshot.handle)}
          <span className="ml-2 text-[13px] font-semibold text-[#94a3b8]">
            {formatVerifiedBadge(snapshot.verified, snapshot.verifiedType)}
          </span>
        </h2>
        <p className="max-w-[68ch] text-[13px] leading-[1.5] text-[#dbe4f5]">
          {snapshot.bio.trim().length > 0
            ? snapshot.bio
            : "No bio detected on X yet — Stage 0 will help you craft a 2-second reader-benefit bio."}
        </p>
      </div>
      <Button className={BTN_SECONDARY} onClick={onEditCredentials}>
        Re-sync / Edit Token
      </Button>
    </div>
  );
}

function SnapshotMetricsGrid({
  snapshot,
  meta,
}: {
  readonly snapshot: SyncedOnboardingSnapshot;
  readonly meta: StageMetadata;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <SnapshotMetricTile
        label="Followers"
        subtext={meta.followerRange}
        value={snapshot.followersCount.toLocaleString()}
      />
      <SnapshotMetricTile
        label="Following"
        subtext="Accounts followed"
        value={snapshot.followingCount.toLocaleString()}
      />
      <SnapshotMetricTile
        label="Recent Posts"
        subtext="Synced to SQLite"
        value={String(snapshot.recentPostsCount)}
      />
      <SnapshotMetricTile
        label="S / F Ratio"
        subtext="Stranger vs Friend"
        value={formatSfRatioLabel(snapshot.sfAudit)}
      />
      <SnapshotMetricTile
        label="Median Views"
        subtext="Rolling 30 posts"
        value={String(Math.round(snapshot.rollingMedianViews))}
      />
      <SnapshotMetricTile
        label="Pinned Post"
        subtext="Ch 4 shop window"
        value={snapshot.pinnedTweetId === null ? "No pinned post" : "Pinned post set"}
      />
    </div>
  );
}

function SnapshotDiagnosisBox({ meta }: { readonly meta: StageMetadata }) {
  return (
    <div className="rounded-[6px] border border-[#1e5bff] bg-[#080e24] p-4">
      <p className="text-[12px] font-bold tracking-[0.04em] text-[#93c5fd] uppercase">
        Your Stage Diagnosis · {meta.badge}
      </p>
      <p className="mt-1 text-[14px] font-bold text-white">{meta.missionHeadline}</p>
      <p className="mt-1 max-w-[70ch] text-[13px] leading-[1.55] text-[#dbe4f5]">{meta.whatWins}</p>
    </div>
  );
}

export function OnboardingSnapshotCard({
  snapshot,
  onContinueStep2,
  onEnterCockpit,
  onEditCredentials,
}: OnboardingSnapshotCardProps) {
  const meta = STAGE_METADATA[snapshot.stageTier];
  const linkScan = useMemo(
    () =>
      scanBioAndPinnedLinks({
        bioText: snapshot.bio,
        pinnedPostText: snapshot.pinnedPostText,
      }),
    [snapshot.bio, snapshot.pinnedPostText],
  );
  return (
    <section
      aria-label="Live synced X profile diagnosis"
      className={`${ENAMEL_CARD} space-y-4 p-5`}
      data-testid="onboarding-synced-snapshot"
    >
      <SnapshotHeader meta={meta} onEditCredentials={onEditCredentials} snapshot={snapshot} />
      <SnapshotMetricsGrid meta={meta} snapshot={snapshot} />
      <UnderTheHoodLinkBanner linkScan={linkScan} surface="enamel" />
      <SnapshotDiagnosisBox meta={meta} />
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Button
          className={BTN_SECONDARY}
          data-testid="onboarding-snapshot-enter-btn"
          onClick={onEnterCockpit}
        >
          Enter My Cockpit Now
        </Button>
        <Button
          className={BTN_PRIMARY}
          data-testid="onboarding-continue-step2-btn"
          onClick={onContinueStep2}
        >
          <span>Step 2: Connect AI Provider</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </section>
  );
}
