import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SKELETON_PORCELAIN,
  SelectField,
  type SelectOption,
} from "../../components/ui";
import type { AccountProfileDto, DailySprintDto, TodayRecentPostDto } from "../../lib";

const NONE_POST_VALUE = "__none__";

export interface DailyLogSaveInput {
  readonly followersSnapshot: number | null;
  readonly bestPostId: string | null;
  readonly oneStrangeThing: string | null;
}

export interface DailyLogCardProps {
  readonly sprint: DailySprintDto | undefined;
  readonly profile: AccountProfileDto | undefined;
  readonly recentPosts: readonly TodayRecentPostDto[];
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly onSave: (input: DailyLogSaveInput) => void;
}

function resolveInitialFollowers(
  sprint: DailySprintDto,
  profile: AccountProfileDto | undefined,
): string {
  if (sprint.followersSnapshot === null) {
    return profile === undefined ? "" : String(profile.followerCount);
  }
  return String(sprint.followersSnapshot);
}

type DailyLogErrorField = "followers" | "all";

function validateDailyLog(
  followersText: string,
  bestPostId: string,
  strangeThing: string,
):
  | { readonly ok: true; readonly data: DailyLogSaveInput }
  | { readonly ok: false; readonly error: string; readonly field: DailyLogErrorField } {
  const trimmedFollowers = followersText.trim();
  let parsedFollowers: number | null = null;
  if (trimmedFollowers.length > 0) {
    const num = Number(trimmedFollowers);
    if (!Number.isFinite(num) || num < 0) {
      return {
        ok: false,
        error: "Followers snapshot must be a non-negative number.",
        field: "followers",
      };
    }
    parsedFollowers = Math.floor(num);
  }
  const trimmedStrange = strangeThing.trim();
  if (parsedFollowers === null && trimmedStrange.length === 0 && bestPostId === NONE_POST_VALUE) {
    return {
      ok: false,
      error: "Enter followers, pick a best post, or note one strange thing first.",
      field: "all",
    };
  }
  return {
    ok: true,
    data: {
      followersSnapshot: parsedFollowers,
      bestPostId: bestPostId === NONE_POST_VALUE ? null : bestPostId,
      oneStrangeThing: trimmedStrange.length > 0 ? trimmedStrange : null,
    },
  };
}

function buildPostOptions(recentPosts: readonly TodayRecentPostDto[]): SelectOption[] {
  const base: SelectOption[] = [{ value: NONE_POST_VALUE, label: "No published post selected" }];
  for (const post of recentPosts) {
    const snippet =
      post.bodyPreview.length > 52 ? `${post.bodyPreview.slice(0, 52)}…` : post.bodyPreview;
    base.push({ value: post.id, label: `${String(post.views)} views · ${snippet}` });
  }
  return base;
}

interface DailyLogTopRowProps {
  readonly followersText: string;
  readonly onFollowersChange: (v: string) => void;
  readonly bestPostId: string;
  readonly onPostChange: (v: string | null) => void;
  readonly postOptions: SelectOption[];
  readonly hasRecentPosts: boolean;
  readonly followersInvalid: boolean;
}

function DailyLogTopRow(p: DailyLogTopRowProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field invalid={p.followersInvalid}>
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Followers Snapshot</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum mt-1.5`}
          inputMode="numeric"
          onValueChange={p.onFollowersChange}
          placeholder="e.g. 67"
          value={p.followersText}
        />
        <FieldDescription className={`${FIELD_DESC_PORCELAIN} mt-1`}>
          Current follower count at the end of today&apos;s sprint.
        </FieldDescription>
      </Field>
      <SelectField
        description={
          p.hasRecentPosts
            ? "Pick the post that sparked the strongest response today."
            : "Publish or log posts in Studio to pick today's standout."
        }
        items={p.postOptions}
        label="Best Post Today"
        onValueChange={p.onPostChange}
        value={p.bestPostId}
      />
    </div>
  );
}

type DailyLogFormProps = Omit<DailyLogCardProps, "isLoading"> & { readonly sprint: DailySprintDto };

function useDailyLogFormState(p: DailyLogFormProps) {
  const [followersDraft, setFollowersDraft] = useState<string | null>(null);
  const [bestPostDraft, setBestPostDraft] = useState<string | null>(null);
  const [strangeDraft, setStrangeDraft] = useState<string | null>(null);
  const [validation, setValidation] = useState<{
    readonly message: string;
    readonly field: DailyLogErrorField;
  } | null>(null);

  const followersText = followersDraft ?? resolveInitialFollowers(p.sprint, p.profile);
  const bestPostId = bestPostDraft ?? p.sprint.bestPostId ?? NONE_POST_VALUE;
  const strangeThing = strangeDraft ?? p.sprint.oneStrangeThing ?? "";
  const postOptions = useMemo(() => buildPostOptions(p.recentPosts), [p.recentPosts]);
  const onPostChange = useCallback((next: string | null) => {
    if (next !== null) {
      setBestPostDraft(next);
    }
  }, []);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const result = validateDailyLog(followersText, bestPostId, strangeThing);
      if (!result.ok) {
        setValidation({ message: result.error, field: result.field });
        return;
      }
      setValidation(null);
      p.onSave(result.data);
    },
    [bestPostId, followersText, p, strangeThing],
  );
  return {
    followersText,
    onFollowersChange: setFollowersDraft,
    bestPostId,
    onPostChange,
    strangeThing,
    onStrangeChange: setStrangeDraft,
    validationError: validation?.message ?? null,
    errorField: validation?.field ?? null,
    postOptions,
    onSubmit,
  };
}

function DailyLogSubmitRow(p: {
  readonly errorMessage: string | null;
  readonly savedMessage: string | null;
  readonly isPending: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage="Marks Slot 5 (5m Daily Log) done when saved."
        savedMessage={p.savedMessage}
      />
      <Button
        aria-busy={p.isPending ? true : undefined}
        className={BTN_PRIMARY}
        disabled={p.isPending}
        focusableWhenDisabled
        type="submit"
      >
        {p.isPending ? (
          <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-white" />
        ) : null}
        <span>Save 5-Min Daily Log</span>
      </Button>
    </div>
  );
}

function DailyLogForm(p: DailyLogFormProps) {
  const f = useDailyLogFormState(p);
  const followersInvalid = f.errorField === "followers" || f.errorField === "all";
  const strangeInvalid = f.errorField === "all";

  return (
    <form className="space-y-4 p-5" onSubmit={f.onSubmit}>
      <DailyLogTopRow
        bestPostId={f.bestPostId}
        followersInvalid={followersInvalid}
        followersText={f.followersText}
        hasRecentPosts={p.recentPosts.length > 0}
        onFollowersChange={f.onFollowersChange}
        onPostChange={f.onPostChange}
        postOptions={f.postOptions}
      />
      <Field invalid={strangeInvalid}>
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>One Strange Thing</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} mt-1.5 max-w-[70ch]`}
          onValueChange={f.onStrangeChange}
          placeholder="What surprised you today — a weird reply, unexpected bookmark ratio, or quiet post that kept getting quotes?"
          rows={3}
          value={f.strangeThing}
        />
        <FieldDescription className={`${FIELD_DESC_PORCELAIN} mt-1`}>
          In a month, this column becomes the most valuable page you own.
        </FieldDescription>
      </Field>
      <DailyLogSubmitRow
        errorMessage={f.validationError ?? p.errorMessage}
        isPending={p.isPending}
        savedMessage={p.savedMessage}
      />
    </form>
  );
}

export function DailyLogCard(props: DailyLogCardProps) {
  const { sprint, isLoading } = props;
  const isLogged =
    sprint !== undefined &&
    (sprint.slotsJson.dailyLogDone ||
      sprint.followersSnapshot !== null ||
      (sprint.oneStrangeThing !== null && sprint.oneStrangeThing.trim().length > 0));
  const pillClass = isLogged
    ? "rounded-full border border-[#22b14c]/40 bg-[#f0fdf4] px-2.5 py-0.5 text-[11px] font-bold text-[#125c28]"
    : "rounded-full border border-[#cbd5e1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]";

  return (
    <section
      aria-label="5-Minute Daily Log"
      className={PORCELAIN_CARD}
      data-testid="daily-log-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-bold text-[#0f172a]">5-Minute Daily Log</h2>
          <p className="text-[12px] text-[#475569]">
            Write down followers, best post, and one thing that was strange.
          </p>
        </div>
        <span className={pillClass}>{isLogged ? "Logged Today" : "Not Logged Yet"}</span>
      </div>
      {isLoading || sprint === undefined ? (
        <div className="space-y-3 p-5">
          <div className={`h-14 w-full ${SKELETON_PORCELAIN}`} />
          <div className={`h-20 w-full ${SKELETON_PORCELAIN}`} />
        </div>
      ) : (
        <DailyLogForm
          key={sprint.id}
          errorMessage={props.errorMessage}
          isPending={props.isPending}
          onSave={props.onSave}
          profile={props.profile}
          recentPosts={props.recentPosts}
          savedMessage={props.savedMessage}
          sprint={sprint}
        />
      )}
    </section>
  );
}
