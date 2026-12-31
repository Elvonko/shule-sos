"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { SCHOOL_FEATURE_LABELS, type SchoolFeature } from "@/lib/features";
import {
  setCommissionStatusAction,
  setSchoolFeatureAction,
  setSchoolStatusAction,
} from "@/app/(app)/platform/actions";

type SchoolRow = {
  id: string;
  slug: string;
  name: string;
  status: string;
  country: string;
  currency: string;
  timezone: string;
  schoolCategory: string;
  _count: { students: number; memberships: number };
  features: Record<SchoolFeature, boolean>;
  onboardingCommission: {
    id: string;
    amountCents: number;
    currency: string;
    status: string;
    paidReference: string | null;
    onboarder: { id: string; name: string; code: string };
  } | null;
};

export function PlatformSchoolControls({ school }: { school: SchoolRow }) {
  const [statusState, statusAction, statusPending] =
    useActionState<FormState, FormData>(setSchoolStatusAction, EMPTY_FORM_STATE);
  const [featureState, featureAction, featurePending] =
    useActionState<FormState, FormData>(setSchoolFeatureAction, EMPTY_FORM_STATE);
  const [commissionState, commissionAction, commissionPending] =
    useActionState<FormState, FormData>(setCommissionStatusAction, EMPTY_FORM_STATE);

  return (
    <article className="card card-pad space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{school.name}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {school.slug}.{process.env.NEXT_PUBLIC_APP_DOMAIN || "localhost:3000"} · {school.country} · {school.currency}
          </p>
        </div>
        <span className={`badge ${school.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
          {school.status === "active" ? "Active" : "Suspended"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">Learners</p>
          <p className="mt-1 font-semibold">{school._count.students}</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">Members</p>
          <p className="mt-1 font-semibold">{school._count.memberships}</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">Category</p>
          <p className="mt-1 font-semibold">{school.schoolCategory}</p>
        </div>
      </div>

      {statusState.error ? <p className="text-sm text-red-700">{statusState.error}</p> : null}
      {statusState.saved ? <p className="text-sm text-emerald-700">School status updated.</p> : null}
      <form action={statusAction} className="flex items-center gap-2">
        <input type="hidden" name="tenantId" value={school.id} />
        <input type="hidden" name="status" value={school.status === "active" ? "suspended" : "active"} />
        <button className={school.status === "active" ? "btn btn-danger" : "btn btn-primary"} type="submit" disabled={statusPending}>
          {statusPending ? "Updating…" : school.status === "active" ? "Suspend school" : "Enable school"}
        </button>
      </form>

      {school.onboardingCommission ? (
        <fieldset className="space-y-3 border-t border-slate-200 pt-4">
          <legend className="text-sm font-semibold">Onboarding commission</legend>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-medium">{school.onboardingCommission.onboarder.name}</p>
              <p className="text-xs text-slate-500">
                {school.onboardingCommission.onboarder.code} · {(school.onboardingCommission.amountCents / 100).toFixed(2)} {school.onboardingCommission.currency}
              </p>
            </div>
            <span className="badge bg-slate-100 text-slate-700">{school.onboardingCommission.status}</span>
          </div>
          {commissionState.error ? <p className="text-sm text-red-700">{commissionState.error}</p> : null}
          {commissionState.saved ? <p className="text-sm text-emerald-700">Commission updated.</p> : null}
          <form action={commissionAction} className="grid gap-2 sm:grid-cols-[150px_1fr_1fr_auto]">
            <input type="hidden" name="commissionId" value={school.onboardingCommission.id} />
            <select className="input" name="status" defaultValue={school.onboardingCommission.status}>
              <option value="PENDING">Pending</option>
              <option value="PAYABLE">Payable</option>
              <option value="PAID">Paid</option>
              <option value="VOID">Void</option>
            </select>
            <input className="input" name="paidReference" maxLength={120} defaultValue={school.onboardingCommission.paidReference ?? ""} placeholder="Payment reference" />
            <input className="input" name="notes" maxLength={500} placeholder="Notes" />
            <button className="btn btn-secondary" type="submit" disabled={commissionPending}>
              {commissionPending ? "Saving…" : "Update"}
            </button>
          </form>
        </fieldset>
      ) : null}

      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-sm font-semibold">Enabled features</legend>
        {featureState.error ? <p className="text-sm text-red-700">{featureState.error}</p> : null}
        {featureState.saved ? <p className="text-sm text-emerald-700">Feature setting updated.</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(SCHOOL_FEATURE_LABELS) as SchoolFeature[]).map((feature) => (
            <form key={feature} action={featureAction} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <input type="hidden" name="tenantId" value={school.id} />
              <input type="hidden" name="feature" value={feature} />
              <input type="hidden" name="enabled" value={school.features[feature] ? "0" : "1"} />
              <span className="text-sm">{SCHOOL_FEATURE_LABELS[feature]}</span>
              <button
                type="submit"
                disabled={featurePending}
                className={[
                  "relative h-6 w-11 rounded-full transition",
                  school.features[feature] ? "bg-emerald-600" : "bg-slate-300",
                ].join(" ")}
                aria-label={`${school.features[feature] ? "Disable" : "Enable"} ${SCHOOL_FEATURE_LABELS[feature]}`}
              >
                <span
                  className={[
                    "absolute top-1 size-4 rounded-full bg-white shadow transition",
                    school.features[feature] ? "left-6" : "left-1",
                  ].join(" ")}
                />
              </button>
            </form>
          ))}
        </div>
      </fieldset>
    </article>
  );
}
