"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { createSchoolAction } from "@/app/(app)/platform/actions";

export function PlatformSchoolForm({
  onboarders,
}: {
  onboarders: Array<{ id: string; name: string; code: string; currency: string; defaultCommissionCents: number }>;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createSchoolAction,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={action} className="card card-pad space-y-5" noValidate>
      <div>
        <h2 className="text-sm font-semibold">Create a school</h2>
        <p className="mt-1 text-sm text-slate-500">Creates the tenant and its first school administrator.</p>
      </div>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      ) : null}
      {state.saved ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          School created successfully.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="school-name">School name</label>
          <input className="input" id="school-name" name="name" maxLength={120} required />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="school-slug">Subdomain slug</label>
          <input className="input" id="school-slug" name="slug" maxLength={40} placeholder="greenhill" required />
          {error("slug") ? <p className="field-error">{error("slug")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="school-category">Category</label>
          <select className="input" id="school-category" name="schoolCategory" defaultValue="PRIVATE">
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="school-currency">Currency</label>
          <input className="input" id="school-currency" name="currency" defaultValue="KES" maxLength={3} required />
        </div>
        <div>
          <label className="label" htmlFor="school-timezone">Timezone</label>
          <input className="input" id="school-timezone" name="timezone" defaultValue="Africa/Nairobi" required />
        </div>
        <div>
          <label className="label" htmlFor="school-country">Country code</label>
          <input className="input" id="school-country" name="country" defaultValue="KE" maxLength={2} required />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="school-motto">Motto <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="school-motto" name="motto" maxLength={180} />
        </div>
        <div>
          <label className="label" htmlFor="campus-name">Main campus <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="campus-name" name="campusName" maxLength={120} />
        </div>
        <div>
          <label className="label" htmlFor="year-name">Academic year <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="year-name" name="academicYearName" maxLength={80} placeholder="2026" />
        </div>
        <div>
          <label className="label" htmlFor="year-start">Year start</label>
          <input className="input" id="year-start" name="academicYearStart" type="date" />
        </div>
        <div>
          <label className="label" htmlFor="year-end">Year end</label>
          <input className="input" id="year-end" name="academicYearEnd" type="date" />
        </div>
      </div>

      <fieldset className="space-y-4 border-t border-slate-200 pt-5">
        <legend className="text-sm font-semibold">Onboarding commission <span className="font-normal text-slate-400">(optional)</span></legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="onboarder-id">Marketer / onboarder</label>
            <select className="input" id="onboarder-id" name="onboarderId" defaultValue="">
              <option value="">No onboarder</option>
              {onboarders.map((onboarder) => (
                <option key={onboarder.id} value={onboarder.id}>
                  {onboarder.name} ({onboarder.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="commission">Override commission</label>
            <input className="input" id="commission" name="commission" placeholder="Uses onboarder default" />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-slate-200 pt-5">
        <legend className="text-sm font-semibold">First school administrator</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="admin-first">First name</label>
            <input className="input" id="admin-first" name="adminFirstName" maxLength={80} required />
          </div>
          <div>
            <label className="label" htmlFor="admin-last">Last name</label>
            <input className="input" id="admin-last" name="adminLastName" maxLength={80} required />
          </div>
          <div>
            <label className="label" htmlFor="admin-email">Email</label>
            <input className="input" id="admin-email" name="adminEmail" type="email" maxLength={254} required />
          </div>
          <div>
            <label className="label" htmlFor="admin-password">Temporary password</label>
            <input className="input" id="admin-password" name="adminPassword" type="password" minLength={12} maxLength={128} required />
          </div>
        </div>
      </fieldset>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create school"}
      </button>
    </form>
  );
}
