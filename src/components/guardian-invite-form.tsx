"use client";

import { useActionState, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import type { InviteState } from "@/app/(app)/guardians/[id]/actions";
import { inviteGuardianAction } from "@/app/(app)/guardians/[id]/actions";

const EMPTY: InviteState = {};

export function GuardianInviteForm({
  guardianId,
  defaultEmail,
}: {
  guardianId: string;
  defaultEmail: string;
}) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(
    inviteGuardianAction,
    EMPTY,
  );
  const [copied, setCopied] = useState(false);
  const error = state.fieldErrors?.email?.[0];

  async function copyLink() {
    if (!state.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(state.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="guardianId" value={guardianId} />

      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      {state.inviteUrl ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-800">
            <Link2 className="size-4" aria-hidden /> Invitation link created
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            Send this single-use link to the guardian. It expires{" "}
            {state.expiresAt ? new Date(state.expiresAt).toLocaleString() : "in seven days"} and
            will not be shown again.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              className="input font-mono text-xs"
              readOnly
              value={state.inviteUrl}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Invitation link"
            />
            <button className="btn btn-secondary shrink-0" type="button" onClick={copyLink}>
              <Copy className="size-4" aria-hidden />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor="invite-email">Email for sign-in</label>
        <input
          className="input"
          id="invite-email"
          name="email"
          type="email"
          defaultValue={defaultEmail}
          autoComplete="off"
          required
          maxLength={254}
          placeholder="parent@example.com"
        />
        {error ? <p className="field-error">{error}</p> : null}
        <p className="hint">
          The guardian signs in with this address. It must not already belong to another account.
        </p>
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create invitation"}
      </button>
    </form>
  );
}
