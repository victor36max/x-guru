import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  PinIcon,
} from "../../components/ui";
import { type IntroVersionDto, patchIntroMetrics, queryKeys } from "../../lib";
import { formatMmSs } from "./studio-state";

interface IntroMetricInputProps {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
}

function IntroMetricInput({ name, label, value, onChange }: IntroMetricInputProps) {
  return (
    <Field className="space-y-1" name={name}>
      <FieldLabel className="text-[11px] font-semibold text-[#94a3b8]">{label}</FieldLabel>
      <Input
        className={`${PORCELAIN_INPUT} tnum py-1.5 text-[12px]`}
        onValueChange={onChange}
        type="number"
        value={value}
      />
    </Field>
  );
}

interface IntroMetricsFormProps {
  readonly version: IntroVersionDto;
  readonly onSaved: () => void;
}

function useIntroMetricsMutation(
  version: IntroVersionDto,
  vals: { views: string; replies: string; bookmarks: string; follows: string },
  onSaved: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      patchIntroMetrics(version.id, {
        views: Math.max(0, Number(vals.views) || 0),
        replies: Math.max(0, Number(vals.replies) || 0),
        bookmarks: Math.max(0, Number(vals.bookmarks) || 0),
        followsGained: Math.max(0, Number(vals.follows) || 0),
      }),
    onSuccess: () => {
      onSaved();
      void queryClient.invalidateQueries({ queryKey: queryKeys.intros });
    },
  });
}

function IntroMetricsForm({ version, onSaved }: IntroMetricsFormProps) {
  const [views, setViews] = useState(String(version.views));
  const [replies, setReplies] = useState(String(version.replies));
  const [bookmarks, setBookmarks] = useState(String(version.bookmarks));
  const [follows, setFollows] = useState(String(version.followsGained));
  const mutation = useIntroMetricsMutation(
    version,
    { views, replies, bookmarks, follows },
    onSaved,
  );
  const handleSave = useCallback(() => {
    mutation.mutate();
  }, [mutation]);

  return (
    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#24345e] pt-3 sm:grid-cols-4">
      <IntroMetricInput
        label="Views"
        name={`introViews-${version.id}`}
        onChange={setViews}
        value={views}
      />
      <IntroMetricInput
        label="Replies"
        name={`introReplies-${version.id}`}
        onChange={setReplies}
        value={replies}
      />
      <IntroMetricInput
        label="Bookmarks"
        name={`introBookmarks-${version.id}`}
        onChange={setBookmarks}
        value={bookmarks}
      />
      <IntroMetricInput
        label="Follows"
        name={`introFollows-${version.id}`}
        onChange={setFollows}
        value={follows}
      />
      <div className="col-span-2 flex justify-end sm:col-span-4">
        <Button className={BTN_PRIMARY} disabled={mutation.isPending} onClick={handleSave}>
          {mutation.isPending ? "Saving…" : "Save Run Metrics"}
        </Button>
      </div>
    </div>
  );
}

interface IntroVersionHeaderProps {
  readonly version: IntroVersionDto;
  readonly pinPending: boolean;
  readonly editingMetrics: boolean;
  readonly onPin: () => void;
  readonly onToggleEdit: () => void;
  readonly onLoad: () => void;
}

function IntroVersionHeader(p: IntroVersionHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="tnum text-[13px] font-bold text-white">
          v{String(p.version.versionNumber)}
        </span>
        <span className="tnum text-[11px] text-[#94a3b8]">
          {formatMmSs(p.version.durationSec)} run
        </span>
        {p.version.isPinned ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#22b14c] bg-[#111b3e] px-2 py-0.5 text-[11px] font-bold text-[#86efac]">
            <PinIcon className="h-3 w-3" />
            <span>Pinned</span>
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {p.version.isPinned ? null : (
          <Button className={BTN_SECONDARY} disabled={p.pinPending} onClick={p.onPin}>
            Pin
          </Button>
        )}
        <Button className={BTN_SECONDARY} onClick={p.onToggleEdit}>
          {p.editingMetrics ? "Close Log" : "Log Metrics"}
        </Button>
        <Button className={BTN_SECONDARY} onClick={p.onLoad}>
          Load to Composer
        </Button>
      </div>
    </div>
  );
}

interface IntroVersionCardProps {
  readonly version: IntroVersionDto;
  readonly pinPending: boolean;
  readonly onPin: (id: string) => void;
  readonly onLoadToComposer: (text: string) => void;
}

function IntroVersionCard({ version, pinPending, onPin, onLoadToComposer }: IntroVersionCardProps) {
  const [editingMetrics, setEditingMetrics] = useState(false);
  const handlePin = useCallback(() => {
    onPin(version.id);
  }, [onPin, version.id]);
  const handleLoad = useCallback(() => {
    onLoadToComposer(
      [version.line1Number, version.line2Role, version.line3Splinter, version.line4Who].join(
        "\n\n",
      ),
    );
  }, [onLoadToComposer, version]);
  const handleToggleEdit = useCallback(() => {
    setEditingMetrics((prev) => !prev);
  }, []);
  const handleSaved = useCallback(() => {
    setEditingMetrics(false);
  }, []);

  return (
    <li className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[#f8fafc]">
      <IntroVersionHeader
        editingMetrics={editingMetrics}
        onLoad={handleLoad}
        onPin={handlePin}
        onToggleEdit={handleToggleEdit}
        pinPending={pinPending}
        version={version}
      />
      <p className="mt-2 whitespace-pre-line text-[12px] leading-[1.5] text-[#dbe4f5]">
        {`${version.line1Number}\n${version.line2Role}\n${version.line3Splinter}\n${version.line4Who}`}
      </p>
      <div className="tnum mt-2.5 flex flex-wrap gap-3 text-[11px] text-[#94a3b8]">
        <span>Views: {String(version.views)}</span>
        <span>Replies: {String(version.replies)}</span>
        <span>Bookmarks: {String(version.bookmarks)}</span>
        <span>Follows: {String(version.followsGained)}</span>
      </div>
      {editingMetrics ? <IntroMetricsForm onSaved={handleSaved} version={version} /> : null}
    </li>
  );
}

interface IntroVarianceHistoryProps {
  readonly versions: readonly IntroVersionDto[];
  readonly pinPending: boolean;
  readonly onPin: (id: string) => void;
  readonly onLoadToComposer: (text: string) => void;
}

export function IntroVarianceHistoryCard(p: IntroVarianceHistoryProps) {
  return (
    <section className={ENAMEL_CARD} data-testid="intro-variance-history">
      <div className="border-b border-[#24345e] px-5 py-4">
        <h3 className="text-[15px] font-bold text-white">
          Run Variance History Log ({String(p.versions.length)})
        </h3>
        <p className="mt-0.5 text-[12px] text-[#94a3b8]">
          Ch 4 proof: Oct 17 got 1,868 views; Oct 26 same words got 176,602. Refresh your shop
          window every milestone.
        </p>
      </div>
      <div className="p-4">
        {p.versions.length === 0 ? (
          <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-4 text-[13px] text-[#94a3b8]">
            No intro versions logged yet. Start the 10:00 timer and save v1 to track views, replies,
            and follows across runs.
          </div>
        ) : (
          <ul className="space-y-3">
            {p.versions.map((version) => (
              <IntroVersionCard
                key={version.id}
                onLoadToComposer={p.onLoadToComposer}
                onPin={p.onPin}
                pinPending={p.pinPending}
                version={version}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
