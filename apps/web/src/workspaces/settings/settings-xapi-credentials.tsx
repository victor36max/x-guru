import { Button } from "@ui-sdk/react/button";
import type { SyntheticEvent } from "react";
import { BTN_PRIMARY, FormStatusLine, PORCELAIN_CARD, PasswordField } from "../../components/ui";
import type { CredentialsStatusDto } from "../../lib";

export interface XApiCredentialsFormProps {
  readonly credentials: CredentialsStatusDto;
  readonly bearerToken: string;
  readonly oauthAccessToken: string;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly isPending: boolean;
  readonly onBearerChange: (v: string) => void;
  readonly onOauthChange: (v: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

function CredentialsStatusBox({ credentials }: { readonly credentials: CredentialsStatusDto }) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px] text-[#475569]">
      <p className="font-semibold text-[#0f172a]">Local credentials status</p>
      <p className="mt-1">
        Bearer Token:{" "}
        <span className="tnum font-semibold text-[#0f172a]">
          {credentials.maskedBearerToken ?? "Not configured"}
        </span>{" "}
        · User OAuth Token:{" "}
        <span className="tnum font-semibold text-[#0f172a]">
          {credentials.maskedUserToken ?? "Not configured"}
        </span>
      </p>
    </div>
  );
}

export function XApiCredentialsForm(p: XApiCredentialsFormProps) {
  return (
    <form className={PORCELAIN_CARD} onSubmit={p.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">BYO X API v2 Credentials</h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Stored locally in your untracked data directory (never in git or SQLite).
        </p>
      </div>
      <div className="space-y-4 p-5">
        <CredentialsStatusBox credentials={p.credentials} />
        <PasswordField
          description="Required for live profile sync, stage diagnosis, and Ask Agent read-only X tools."
          label="X API Bearer Token (Read / Sync)"
          name="xapiBearerToken"
          onValueChange={p.onBearerChange}
          placeholder="Paste X API v2 Bearer Token…"
          toggleLabel="Show Bearer Token"
          value={p.bearerToken}
        />
        <PasswordField
          description="Only used after explicit human confirmation at the 5-Check Publish Gate."
          label="X API OAuth User Access Token (Optional Gated Publish)"
          name="xapiUserToken"
          onValueChange={p.onOauthChange}
          placeholder="Paste OAuth 2.0 User Access Token…"
          toggleLabel="Show User Access Token"
          value={p.oauthAccessToken}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={p.errorMessage}
          idleMessage="Secrets are masked after saving (0600 mode)."
          savedMessage={p.statusMessage}
        />
        <Button className={BTN_PRIMARY} disabled={p.isPending} type="submit">
          {p.isPending ? "Saving…" : "Save X API Credentials"}
        </Button>
      </div>
    </form>
  );
}
