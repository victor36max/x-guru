import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type TopicPillarDto,
  buildClientPostIntentUrl,
  copyWithCallback,
  createRadarPost,
  queryKeys,
} from "../../lib";
import { UnansweredRespondersCard } from "./unanswered-responders-card";

export interface LetsConnectCardProps {
  readonly profile: AccountProfileDto | undefined;
  readonly topics: readonly TopicPillarDto[];
  readonly onLoadResponderIntoFlow: (handle: string, note: string) => void;
}

interface LetsConnectPreset {
  readonly id: string;
  readonly label: string;
  readonly text: string;
}

function buildPresets(
  profile: AccountProfileDto | undefined,
  topics: readonly TopicPillarDto[],
): readonly LetsConnectPreset[] {
  const firstTopic = topics.at(0)?.label ?? "tech";
  const rawHandle = profile?.handle.trim().replace(/^@+/u, "") ?? "";
  const handleName = rawHandle.length > 0 ? rawHandle : "solo builder";
  return [
    { id: "simple", label: "Direct Topic", text: `If you are in ${firstTopic}, let's connect.` },
    {
      id: "life-work",
      label: "Life + Building",
      text: `Building ${firstTopic} tools in public. Fellow builders, let's connect.`,
    },
    {
      id: "question",
      label: "Intro + Question",
      text: `I'm ${handleName}, shipping in ${firstTopic}. What are you building these days? Let's connect.`,
    },
  ];
}

function PresetButton({
  preset,
  onSelect,
}: {
  readonly preset: LetsConnectPreset;
  readonly onSelect: (text: string) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(preset.text);
  }, [onSelect, preset.text]);
  return (
    <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleClick}>
      {preset.label}
    </Button>
  );
}

function useLetsConnectSave(
  postDraft: string,
  onSaved: (msg: string | null) => void,
  onError: (msg: string | null) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      createRadarPost({ kind: "lets_connect", body: postDraft.trim(), rawDraft: postDraft.trim() }),
    onSuccess: () => {
      onError(null);
      onSaved(
        'Saved "Let\'s Connect" post. Answer every responder below so nobody is left hanging.',
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.publishedPosts });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save Let's Connect post.");
    },
  });
}

function LetsConnectActions(p: {
  readonly postIntentUrl: string;
  readonly savePending: boolean;
  readonly onCopy: () => void;
  readonly onSave: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} onClick={p.onCopy}>
        Copy Post
      </Button>
      <a
        className={BTN_PORCELAIN_SECONDARY}
        href={p.postIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open in X
      </a>
      <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.savePending} onClick={p.onSave}>
        {p.savePending ? "Saving…" : "Save Post"}
      </Button>
    </div>
  );
}

function useLetsConnectLauncher(presets: readonly LetsConnectPreset[]) {
  const [postDraft, setPostDraft] = useState(
    presets[2]?.text ?? "What are you building these days? Let's connect.",
  );
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savePostMutation = useLetsConnectSave(postDraft, setSavedMessage, setErrorMessage);
  const postIntentUrl = useMemo(() => buildClientPostIntentUrl(postDraft), [postDraft]);
  const handleCopy = useCallback(() => {
    const trimmed = postDraft.trim();
    if (trimmed.length === 0) {
      setErrorMessage('Write your "Let\'s Connect" post first.');
      return;
    }
    copyWithCallback(trimmed, (copied) => {
      setErrorMessage(null);
      setSavedMessage(copied ? 'Copied "Let\'s Connect" post to clipboard.' : "Copy manually.");
    });
  }, [postDraft]);
  const handleSave = useCallback(() => {
    if (postDraft.trim().length === 0) {
      setErrorMessage('Write your "Let\'s Connect" post before saving.');
      return;
    }
    savePostMutation.mutate();
  }, [postDraft, savePostMutation]);
  return {
    postDraft,
    setPostDraft,
    savedMessage,
    errorMessage,
    postIntentUrl,
    savePending: savePostMutation.isPending,
    handleCopy,
    handleSave,
  };
}

function LetsConnectLauncherSection({
  presets,
}: {
  readonly presets: readonly LetsConnectPreset[];
}) {
  const s = useLetsConnectLauncher(presets);
  return (
    <section
      aria-label="Let's Connect post launcher"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="lets-connect-launcher"
    >
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          &ldquo;Let&rsquo;s Connect&rdquo; Launcher (Ch 5)
        </h3>
        <p className="text-[12px] text-[#475569]">
          Puts the reader&rsquo;s name on the table and leaves yours in the corner.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <PresetButton key={preset.id} onSelect={s.setPostDraft} preset={preset} />
        ))}
      </div>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          &ldquo;Let&rsquo;s Connect&rdquo; Post Draft
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={s.setPostDraft}
          rows={3}
          value={s.postDraft}
        />
      </Field>
      <LetsConnectActions
        onCopy={s.handleCopy}
        onSave={s.handleSave}
        postIntentUrl={s.postIntentUrl}
        savePending={s.savePending}
      />
      <FormStatusLine
        errorMessage={s.errorMessage}
        idleMessage="Plain, human 1-2 lines beat clever essays when your account is under 1K."
        savedMessage={s.savedMessage}
      />
    </section>
  );
}

export function LetsConnectCard({
  profile,
  topics,
  onLoadResponderIntoFlow,
}: LetsConnectCardProps) {
  const presets = useMemo(() => buildPresets(profile, topics), [profile, topics]);
  return (
    <div className="space-y-5">
      <LetsConnectLauncherSection presets={presets} />
      <UnansweredRespondersCard onLoadResponderIntoFlow={onLoadResponderIntoFlow} />
    </div>
  );
}
