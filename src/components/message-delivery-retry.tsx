"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { retryMessageDeliveriesAction } from "@/app/(app)/messages/actions";

export function MessageDeliveryRetry({ messageId }: { messageId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    retryMessageDeliveriesAction,
    EMPTY_FORM_STATE,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="messageId" value={messageId} />
      <button className="btn btn-secondary" type="submit" disabled={pending}>
        <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden />
        {pending ? "Retrying…" : "Retry failed copies"}
      </button>
      {state.saved ? (
        <span role="status" className="text-xs font-medium text-emerald-700">
          Retry complete. Refresh counts below.
        </span>
      ) : null}
      {state.error ? (
        <span role="alert" className="text-xs font-medium text-red-700">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
