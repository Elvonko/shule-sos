"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { requestDemoAction, type DemoFormState } from "@/app/(marketing)/contact/actions";

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="field-error">{messages[0]}</p>;
}

const learnerRanges = ["1–100", "101–300", "301–700", "701–1500", "1500+"];

export function DemoForm() {
  const [state, formAction, pending] = useActionState<DemoFormState, FormData>(
    requestDemoAction,
    {},
  );

  if (state.saved) {
    return (
      <div className="card card-pad">
        <span className="grid size-11 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <h3 className="mt-4 text-lg font-semibold text-slate-900">Request received.</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          We will reply within one school day, usually much sooner. If it is urgent, call
          {" "}
          <a href="tel:+254700123456" className="font-medium text-emerald-800 hover:underline">
            +254 700 123 456
          </a>
          .
        </p>
        <p className="mt-4 text-xs text-slate-500">
          We only use your details to answer this enquiry. No newsletter, no resale.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="card card-pad space-y-4" noValidate>
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Book a free demo</h2>
        <p className="mt-1 text-sm text-slate-600">
          Twenty minutes with your own school in mind. No card, no commitment.
        </p>
      </div>

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="firstName">
            First name
          </label>
          <input
            className="input"
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            required
            maxLength={80}
            aria-invalid={state.fieldErrors?.firstName ? true : undefined}
          />
          <FieldError messages={state.fieldErrors?.firstName} />
        </div>
        <div>
          <label className="label" htmlFor="lastName">
            Last name
          </label>
          <input
            className="input"
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            required
            maxLength={80}
            aria-invalid={state.fieldErrors?.lastName ? true : undefined}
          />
          <FieldError messages={state.fieldErrors?.lastName} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="email">
            Work email
          </label>
          <input
            className="input"
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
            placeholder="you@school.ac.ke"
            aria-invalid={state.fieldErrors?.email ? true : undefined}
          />
          <FieldError messages={state.fieldErrors?.email} />
        </div>
        <div>
          <label className="label" htmlFor="phone">
            Phone <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            className="input"
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            placeholder="+254 7…"
            aria-invalid={state.fieldErrors?.phone ? true : undefined}
          />
          <FieldError messages={state.fieldErrors?.phone} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
        <div>
          <label className="label" htmlFor="school">
            School
          </label>
          <input
            className="input"
            id="school"
            name="school"
            autoComplete="organization"
            required
            maxLength={120}
            aria-invalid={state.fieldErrors?.school ? true : undefined}
          />
          <FieldError messages={state.fieldErrors?.school} />
        </div>
        <div>
          <label className="label" htmlFor="learners">
            Learners
          </label>
          <select className="input" id="learners" name="learners" defaultValue="">
            <option value="">Select a range</option>
            {learnerRanges.map((range) => (
              <option key={range} value={range}>
                {range}
              </option>
            ))}
          </select>
          <FieldError messages={state.fieldErrors?.learners} />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="message">
          What would you like to see?
        </label>
        <textarea
          className="input min-h-28 resize-y"
          id="message"
          name="message"
          required
          maxLength={2000}
          placeholder="Fees and M-Pesa, attendance, the timetable — or all of it."
          aria-invalid={state.fieldErrors?.message ? true : undefined}
        />
        <FieldError messages={state.fieldErrors?.message} />
      </div>

      <div aria-hidden className="hidden">
        <label htmlFor="company_website">Company website</label>
        <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
      </div>

      <button className="btn btn-primary w-full" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Request the demo"}
      </button>

      <p className="text-center text-xs text-slate-500">
        We reply within one school day. Your details are used for this enquiry only.
      </p>
    </form>
  );
}
