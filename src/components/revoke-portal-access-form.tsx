"use client";

import { useActionState } from "react";
import { ShieldOff } from "lucide-react";
import type { RevokeState } from "@/app/(app)/guardians/[id]/actions";
import { revokePortalAccessAction } from "@/app/(app)/guardians/[id]/actions";

const EMPTY: RevokeState = {};

export function RevokePortalAccessForm({ guardianId }: { guardianId: string }) {
  const [state, formAction, pending] = useActionState<RevokeState, FormData>(
    revokePortalAccessAction,
    EMPTY,
  );

  if (state.revoked) {
    return (
      <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        Portal access removed. The guardian can no longer sign in for this school.
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="guardianId" value={guardianId} />
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      <p className="text-xs text-slate-500">
        This signs the guardian out everywhere, deletes their parent-only account and revokes any
        pending invitations. Their learner records stay untouched.
      </p>
      <button className="btn btn-secondary" type="submit" disabled={pending}>
        <ShieldOff className="size-4" aria-hidden />
        {pending ? "Removing…" : "Remove portal access"}
      </button>
    </form>
  );
}
