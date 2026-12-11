"use client";

import { useActionState } from "react";
import { CheckCircle2, Send, Undo2 } from "lucide-react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import {
  approveMessageAction,
  rejectMessageAction,
  submitMessageAction,
} from "@/app/(app)/messages/actions";

export function SubmitMessageForm({ messageId }: { messageId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    submitMessageAction,
    EMPTY_FORM_STATE,
  );

  if (state.saved) {
    return (
      <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        Submitted. A second staff member must approve it before parents see it.
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="messageId" value={messageId} />
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        <Send className="size-4" aria-hidden />
        {pending ? "Submitting…" : "Submit for approval"}
      </button>
    </form>
  );
}

export function ModerationForms({ messageId }: { messageId: string }) {
  const [approveState, approveAction, approvePending] = useActionState<FormState, FormData>(
    approveMessageAction,
    EMPTY_FORM_STATE,
  );
  const [rejectState, rejectAction, rejectPending] = useActionState<FormState, FormData>(
    rejectMessageAction,
    EMPTY_FORM_STATE,
  );
  const error = rejectState.fieldErrors?.reason?.[0];

  if (approveState.saved) {
    return (
      <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        Approved. The message is now visible to the selected audience.
      </div>
    );
  }

  if (rejectState.saved) {
    return (
      <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        Returned to the author. They can edit and resubmit it.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {approveState.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {approveState.error}
        </div>
      ) : null}
      <form action={approveAction}>
        <input type="hidden" name="messageId" value={messageId} />
        <button className="btn btn-primary" type="submit" disabled={approvePending}>
          <CheckCircle2 className="size-4" aria-hidden />
          {approvePending ? "Approving…" : "Approve and publish"}
        </button>
      </form>

      <form action={rejectAction} className="space-y-2 border-t border-slate-200 pt-4">
        <input type="hidden" name="messageId" value={messageId} />
        {rejectState.error ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {rejectState.error}
          </div>
        ) : null}
        <label className="label" htmlFor="reason">Return to author with a reason</label>
        <textarea
          className="input min-h-20"
          id="reason"
          name="reason"
          required
          maxLength={300}
          placeholder="What should change before this is published?"
        />
        {error ? <p className="field-error">{error}</p> : null}
        <button className="btn btn-secondary" type="submit" disabled={rejectPending}>
          <Undo2 className="size-4" aria-hidden />
          {rejectPending ? "Returning…" : "Return to author"}
        </button>
      </form>
    </div>
  );
}
