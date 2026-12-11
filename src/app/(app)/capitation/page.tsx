import type { Metadata } from "next";
import { Landmark, AlertTriangle, ReceiptText, Wallet } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { getCapitationOverview } from "@/lib/repositories/capitation";
import { todayKey } from "@/lib/dates";
import { formatDate, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import {
  CAPITATION_LEVEL_LABELS,
  CAPITATION_TERM_LABELS,
  isCapitationLevel,
  isCapitationTerm,
  SCHOOL_CATEGORY_LABELS,
} from "@/lib/capitation";
import { AccessDenied } from "@/components/access-denied";
import { CapitationRateForm } from "@/components/capitation-rate-form";
import { CapitationDisbursementForm } from "@/components/capitation-disbursement-form";
import {
  recordCapitationDisbursementAction,
  saveCapitationRateAction,
  setSchoolCategoryAction,
} from "./actions";

export const metadata: Metadata = { title: "Capitation" };

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function CapitationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "capitation:read")) {
    return <AccessDenied permission="capitation:read" />;
  }

  const params = await searchParams;
  const overview = await getCapitationOverview(tenant.id, first(params.yearId) || undefined);
  const canWrite = can(session.role, "capitation:write");
  const canSettings = can(session.role, "settings:write");
  const today = todayKey(tenant.timezone);

  const cards = [
    {
      label: "Expected",
      value: formatMoney(overview.totals.expectedCents, tenant.currency),
      hint: `${overview.totals.learners} eligible learner${overview.totals.learners === 1 ? "" : "s"}`,
      icon: Wallet,
    },
    {
      label: "Received",
      value: formatMoney(overview.totals.receivedCents, tenant.currency),
      hint: `${overview.totals.disbursementCount} disbursement${overview.totals.disbursementCount === 1 ? "" : "s"}`,
      icon: ReceiptText,
    },
    {
      label: "Outstanding",
      value: formatMoney(Math.max(overview.totals.varianceCents, 0), tenant.currency),
      hint: overview.totals.varianceCents < 0 ? "Received above expected" : "Expected minus received",
      icon: Landmark,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Capitation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Government grant expected vs received. This is school income, not parent fee balance.
          </p>
        </div>
        {overview.years.length > 0 ? (
          <form method="get" action="/capitation" className="flex items-end gap-2">
            <div>
              <label className="label" htmlFor="yearId">Academic year</label>
              <select className="input" id="yearId" name="yearId" defaultValue={overview.year?.id ?? ""}>
                {overview.years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}{year.isCurrent ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-secondary" type="submit">View</button>
          </form>
        ) : null}
      </div>

      {!overview.isPublic ? (
        <div className="card card-pad border-amber-200 bg-amber-50">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
            <div>
              <p className="text-sm font-medium text-amber-900">Capitation is for public schools</p>
              <p className="mt-1 text-sm text-amber-800">
                This school is marked as {SCHOOL_CATEGORY_LABELS[overview.tenant.schoolCategory as "PUBLIC" | "PRIVATE"] ?? overview.tenant.schoolCategory}.
                Rates and disbursements are disabled until it is set to Public.
              </p>
              {canSettings ? (
                <form action={setSchoolCategoryAction} className="mt-3 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="schoolCategory" value="PUBLIC" />
                  <button className="btn btn-primary" type="submit">Mark as public school</button>
                </form>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {canSettings ? (
        <form action={setSchoolCategoryAction} className="card card-pad flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="schoolCategory">School category</label>
            <select className="input" id="schoolCategory" name="schoolCategory" defaultValue={overview.tenant.schoolCategory}>
              <option value="PUBLIC">Public school</option>
              <option value="PRIVATE">Private school</option>
            </select>
          </div>
          <button className="btn btn-secondary" type="submit">Save category</button>
          <p className="text-xs text-slate-500">Capitation tracking applies to public schools.</p>
        </form>
      ) : null}

      {overview.warnings.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <ul className="list-disc space-y-1 pl-5">
            {overview.warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Icon className="size-5" aria-hidden />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">
            Expected vs received{overview.year ? ` · ${overview.year.name}` : ""}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Expected = active learners in level × rate per learner. Learners with no academic year are included.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Level</th>
                <th className="th text-right">Learners</th>
                <th className="th text-right">Rate / learner</th>
                <th className="th text-right">Expected</th>
                <th className="th text-right">Received</th>
                <th className="th text-right">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {overview.levels.map((row) => (
                <tr key={row.level}>
                  <td className="td font-medium">{row.label}</td>
                  <td className="td text-right font-mono">{row.learners}</td>
                  <td className="td text-right font-mono">
                    {row.rateActive ? formatMoney(row.rateCents, overview.currency) : <span className="text-slate-400">No rate</span>}
                  </td>
                  <td className="td text-right font-mono">{formatMoney(row.expectedCents, overview.currency)}</td>
                  <td className="td text-right font-mono">{formatMoney(row.receivedCents, overview.currency)}</td>
                  <td className={["td text-right font-mono", row.varianceCents > 0 ? "text-amber-700" : row.varianceCents < 0 ? "text-emerald-700" : "text-slate-600"].join(" ")}>
                    {row.varianceCents < 0 ? "+" : ""}{formatMoney(Math.abs(row.varianceCents), overview.currency)}
                    {row.varianceCents < 0 ? " over" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50">
              <tr>
                <th className="td text-left font-semibold">Total</th>
                <td className="td text-right font-mono">{overview.totals.learners}</td>
                <td className="td text-right text-slate-400">—</td>
                <td className="td text-right font-mono">{formatMoney(overview.totals.expectedCents, overview.currency)}</td>
                <td className="td text-right font-mono">{formatMoney(overview.totals.receivedCents, overview.currency)}</td>
                <td className="td text-right font-mono">
                  {overview.totals.varianceCents < 0 ? "+" : ""}{formatMoney(Math.abs(overview.totals.varianceCents), overview.currency)}
                  {overview.totals.varianceCents < 0 ? " over" : ""}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {canWrite && overview.isPublic ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="card card-pad">
            <h2 className="text-sm font-semibold">Capitation rate</h2>
            <p className="mt-1 text-sm text-slate-500">Set the amount per learner for a level and year. Saving again updates the rate.</p>
            <div className="mt-4">
              <CapitationRateForm
                action={saveCapitationRateAction}
                academicYears={overview.years}
                currency={overview.currency}
                defaultYearId={overview.year?.id}
              />
            </div>
          </div>

          <div className="card card-pad">
            <h2 className="text-sm font-semibold">Record disbursement</h2>
            <p className="mt-1 text-sm text-slate-500">Record government/bank funds received. This does not affect parent balances.</p>
            <div className="mt-4">
              <CapitationDisbursementForm
                action={recordCapitationDisbursementAction}
                academicYears={overview.years}
                currency={overview.currency}
                defaultYearId={overview.year?.id}
                today={today}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Disbursements</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Date</th>
                <th className="th">Reference</th>
                <th className="th">Level</th>
                <th className="th">Term</th>
                <th className="th text-right">Amount</th>
                <th className="th">Recorded by</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {overview.disbursements.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={6}>
                    No capitation disbursements recorded for this year.
                  </td>
                </tr>
              ) : (
                overview.disbursements.map((row) => (
                  <tr key={row.id}>
                    <td className="td text-sm">{formatDate(row.receivedAt, tenant.timezone)}</td>
                    <td className="td">
                      <span className="font-medium">{row.reference}</span>
                      {row.notes ? <p className="mt-0.5 text-xs text-slate-500">{row.notes}</p> : null}
                    </td>
                    <td className="td text-sm">{isCapitationLevel(row.level) ? CAPITATION_LEVEL_LABELS[row.level] : titleCase(row.level)}</td>
                    <td className="td text-sm">{row.term && isCapitationTerm(row.term) ? CAPITATION_TERM_LABELS[row.term] : row.term ? titleCase(row.term) : "—"}</td>
                    <td className="td text-right font-mono">{formatMoney(row.amountCents, row.currency)}</td>
                    <td className="td text-sm text-slate-500">
                      {row.recordedBy ? `${row.recordedBy.firstName} ${row.recordedBy.lastName}` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
