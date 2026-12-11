"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

export type StudentFormValues = {
  admissionNo?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  gender?: string;
  dateOfBirth?: string;
  status?: string;
  campusId?: string;
  schoolClassId?: string;
  academicYearId?: string;
  notes?: string;
};

type Reference = { id: string; name: string };

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  initial?: StudentFormValues;
  references: { campuses: Reference[]; classes: Reference[]; academicYears: Reference[] };
  submitLabel: string;
};

export function StudentForm({ action, initial, references, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );

  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-8" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Changes saved.
        </div>
      ) : null}

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-slate-900">Learner</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="admissionNo">Admission number</label>
            <input className="input" id="admissionNo" name="admissionNo" defaultValue={initial?.admissionNo ?? ""} maxLength={24} required autoComplete="off" />
            {error("admissionNo") ? <p className="field-error">{error("admissionNo")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="firstName">First name</label>
            <input className="input" id="firstName" name="firstName" defaultValue={initial?.firstName ?? ""} maxLength={80} required />
            {error("firstName") ? <p className="field-error">{error("firstName")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="middleName">Middle name <span className="font-normal text-slate-400">(optional)</span></label>
            <input className="input" id="middleName" name="middleName" defaultValue={initial?.middleName ?? ""} maxLength={80} />
            {error("middleName") ? <p className="field-error">{error("middleName")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="lastName">Last name</label>
            <input className="input" id="lastName" name="lastName" defaultValue={initial?.lastName ?? ""} maxLength={80} required />
            {error("lastName") ? <p className="field-error">{error("lastName")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="gender">Gender</label>
            <select className="input" id="gender" name="gender" defaultValue={initial?.gender ?? "FEMALE"}>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
            {error("gender") ? <p className="field-error">{error("gender")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="dateOfBirth">Date of birth</label>
            <input className="input" id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={initial?.dateOfBirth ?? ""} />
            {error("dateOfBirth") ? <p className="field-error">{error("dateOfBirth")}</p> : null}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-slate-900">Placement</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select className="input" id="status" name="status" defaultValue={initial?.status ?? "active"}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="graduated">Graduated</option>
              <option value="transferred">Transferred</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="campusId">Campus</label>
            <select className="input" id="campusId" name="campusId" defaultValue={initial?.campusId ?? ""}>
              <option value="">Not set</option>
              {references.campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>{campus.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="schoolClassId">Class</label>
            <select className="input" id="schoolClassId" name="schoolClassId" defaultValue={initial?.schoolClassId ?? ""}>
              <option value="">Not set</option>
              {references.classes.map((schoolClass) => (
                <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="academicYearId">Academic year</label>
            <select className="input" id="academicYearId" name="academicYearId" defaultValue={initial?.academicYearId ?? ""}>
              <option value="">Not set</option>
              {references.academicYears.map((year) => (
                <option key={year.id} value={year.id}>{year.name}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-slate-900">Notes</legend>
        <textarea className="input min-h-24" id="notes" name="notes" defaultValue={initial?.notes ?? ""} maxLength={1000} />
        {error("notes") ? <p className="field-error">{error("notes")}</p> : null}
      </fieldset>

      <div className="flex items-center gap-3 border-t border-slate-200 pt-6">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <a className="btn btn-secondary" href="/students">Cancel</a>
      </div>
    </form>
  );
}
