"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type GuardianOption = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
};

export function LinkGuardianForm({
  action,
  guardians,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  guardians: GuardianOption[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );

  return (
    <form action={formAction} className="mt-3 space-y-3">
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      {state.saved ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Guardian linked.
        </p>
      ) : null}

      <select className="input" name="guardianId" required defaultValue="">
        <option value="" disabled>Select guardian…</option>
        {guardians.map((guardian) => (
          <option key={guardian.id} value={guardian.id}>
            {guardian.lastName}, {guardian.firstName} ({guardian.phone})
          </option>
        ))}
      </select>

      <div className="grid grid-cols-2 gap-3">
        <select className="input" name="relationship" defaultValue="MOTHER">
          <option value="MOTHER">Mother</option>
          <option value="FATHER">Father</option>
          <option value="GUARDIAN">Guardian</option>
          <option value="SPONSOR">Sponsor</option>
          <option value="OTHER">Other</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="isPrimary" className="size-4 rounded border-slate-300" />
          Primary
        </label>
      </div>

      <button className="btn btn-secondary w-full" type="submit" disabled={pending}>
        {pending ? "Linking…" : "Link guardian"}
      </button>
    </form>
  );
}
