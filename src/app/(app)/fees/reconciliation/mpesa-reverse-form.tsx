"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { reverseMpesaAction } from "./actions";

export function MpesaReverseForm({ transactionId }: { transactionId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    reverseMpesaAction,
    EMPTY_FORM_STATE,
  );
  return (
    <details>
      <summary className="cursor-pointer text-xs text-red-700">Reverse</summary>
      <form action={action} className="mt-2 flex flex-col gap-2" noValidate>
        <input type="hidden" name="transactionId" value={transactionId} />
        <input
          className="input min-w-44"
          name="reason"
          minLength={3}
          maxLength={200}
          required
          placeholder="Reversal reason"
        />
        {state.error ? <p role="alert" className="text-xs text-red-700">{state.error}</p> : null}
        {state.saved ? <p className="text-xs text-emerald-700">Reversed.</p> : null}
        <button className="btn btn-danger" type="submit" disabled={pending}>
          {pending ? "Reversing…" : "Confirm reversal"}
        </button>
      </form>
    </details>
  );
}
