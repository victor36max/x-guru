import { Link } from "@tanstack/react-router";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { ChangeEvent } from "react";
import { ArrowRightIcon, FIELD_LABEL_PORCELAIN, PORCELAIN_INPUT } from "../../components/ui";
import { type IntroVersionDto, type PostDto, formatHandle } from "../../lib";

function AvatarCircle({
  handle,
  imageSrc,
}: {
  readonly handle: string;
  readonly imageSrc: string | null;
}) {
  const initials = handle.replace(/^@+/u, "").slice(0, 2).toUpperCase() || "XG";
  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#1e5bff] bg-[#0b1230] text-[20px] font-bold text-white">
      {imageSrc === null ? (
        <span>{initials}</span>
      ) : (
        <img
          alt={`${formatHandle(handle)} avatar preview`}
          className="h-full w-full object-cover"
          src={imageSrc}
        />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-full border border-dashed border-[#ffc20e]/80"
      />
    </div>
  );
}

function AvatarPathInputs({
  avatarPath,
  onAvatarPathChange,
  onFileChange,
}: {
  readonly avatarPath: string;
  readonly onAvatarPathChange: (value: string) => void;
  readonly onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Field className="space-y-1" name="profileAvatarPath">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Avatar Image URL / Local Path</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onAvatarPathChange}
          placeholder="/path/to/portrait.png or https://…"
          value={avatarPath}
        />
      </Field>
      <div className="space-y-1">
        <label className={FIELD_LABEL_PORCELAIN} htmlFor="vault-avatar-file-input">
          Preview Local Portrait File
        </label>
        <input
          accept="image/*"
          className="block w-full rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 py-2 text-[12px] text-[#0f172a]"
          id="vault-avatar-file-input"
          onChange={onFileChange}
          type="file"
        />
      </div>
    </div>
  );
}

export function AvatarFacePreview({
  handle,
  avatarPreviewUrl,
  avatarPath,
  onAvatarPathChange,
  onFileChange,
}: {
  readonly handle: string;
  readonly avatarPreviewUrl: string | null;
  readonly avatarPath: string;
  readonly onAvatarPathChange: (value: string) => void;
  readonly onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const imageSrc =
    avatarPreviewUrl ??
    (avatarPath.startsWith("http://") ||
    avatarPath.startsWith("https://") ||
    avatarPath.startsWith("data:")
      ? avatarPath
      : null);
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <AvatarCircle handle={handle} imageSrc={imageSrc} />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-[13px] font-bold text-[#0f172a]">
          Face-Area Avatar Check (dashed ring = &gt;50% face target)
        </p>
        <AvatarPathInputs
          avatarPath={avatarPath}
          onAvatarPathChange={onAvatarPathChange}
          onFileChange={onFileChange}
        />
      </div>
    </div>
  );
}

export function PinnedIntroPreview({
  pinnedIntro,
}: {
  readonly pinnedIntro: IntroVersionDto | null;
}) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">Pinned 4-Line Intro (Ch 4)</h3>
        <Link
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1548cc] hover:underline"
          to="/studio"
        >
          <span>Intro Studio</span>
          <ArrowRightIcon className="h-3 w-3" />
        </Link>
      </div>
      {pinnedIntro === null ? (
        <p className="mt-2 text-[12px] leading-[1.5] text-[#475569]">
          No pinned 4-line intro recorded yet. Write and pin your 4 lines in Studio (10:00 cap).
        </p>
      ) : (
        <div className="mt-2 space-y-1 text-[13px] leading-[1.45] text-[#0f172a]">
          <p>{pinnedIntro.line1Number}</p>
          <p>{pinnedIntro.line2Role}</p>
          <p>{pinnedIntro.line3Splinter}</p>
          <p>{pinnedIntro.line4Who}</p>
        </div>
      )}
    </div>
  );
}

export function TopFiveFeedCohesion({ recentPosts }: { readonly recentPosts: readonly PostDto[] }) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <h3 className="text-[13px] font-bold text-[#0f172a]">
        Top-5 Feed Cohesion ({String(Math.min(5, recentPosts.length))} recent)
      </h3>
      {recentPosts.length === 0 ? (
        <p className="mt-2 text-[12px] leading-[1.5] text-[#475569]">
          No published posts in SQLite yet. Import via CSV in Lab or ship your Day 1 post in Studio.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-[12px] text-[#0f172a]">
          {recentPosts.slice(0, 5).map((post) => (
            <li
              key={post.id}
              className="flex items-center justify-between gap-2 rounded-[4px] border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1.5"
            >
              <span className="truncate">{post.body.split("\n")[0] ?? "(empty)"}</span>
              <span className="tnum shrink-0 font-semibold text-[#475569]">
                {String(post.views)} views
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
