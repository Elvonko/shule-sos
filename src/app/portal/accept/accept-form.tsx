"use client";

import { useActionState } from "react";
import { acceptInviteAction, type AcceptState } from "./actions";

const EMPTY: AcceptState = {};

export function AcceptInviteForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [state, formAction, pending] = useActionState<AcceptState, FormData>(
    acceptInviteAction,
    EMPTY,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />

      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input bg-slate-50" id="email" value={email} readOnly disabled />
        <p className="hint">This address is fixed by the school invitation.</p>
      </div>

      <div>
        <label className="label" htmlFor="password">Choose a password</label>
        <input
          className="input"
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          placeholder="At least 12 characters"
        />
        {error("password") ? <p className="field-error">{error("password")}</p> : null}
      </div>

      <div>
        <label className="label" htmlFor="confirmPassword">Repeat password</label>
        <input
          className="input"
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          placeholder="Repeat the password"
        />
        {error("confirmPassword") ? <p className="field-error">{error("confirmPassword")}</p> : null}
      </div>

      <ul className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <li>At least 12 characters.</li>
        <li>Upper and lower case, a number and a symbol.</li>
        <li>No spaces and no common password words.</li>
      </ul>

      <button className="btn btn-primary w-full" type="submit" disabled={pending}>
        {pending ? "Activating…" : "Activate portal access"}
      </button>
    </form>
  );
}
