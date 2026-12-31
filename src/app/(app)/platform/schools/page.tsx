import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { listOnboarders, listSchools } from "@/lib/repositories/platform";
import { PlatformSchoolForm } from "@/components/platform-school-form";
import { PlatformSchoolControls } from "@/components/platform-school-controls";
import { PlatformOnboarderForm } from "@/components/platform-onboarder-form";

export const metadata: Metadata = { title: "School administration" };

export default async function PlatformSchoolsPage() {
  const context = await requireSession();
  if (!context.session.user.isSuperAdmin) notFound();
  const [schools, onboarders] = await Promise.all([listSchools(), listOnboarders()]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">School administration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create schools, set up initial records, suspend access, and control enabled modules.
        </p>
      </div>
      <PlatformOnboarderForm />
      {onboarders.length > 0 ? (
        <section className="card overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Marketers / onboarders ({onboarders.length})</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {onboarders.map((onboarder) => {
              const pending = onboarder.commissions
                .filter((commission) => commission.status === "PENDING" || commission.status === "PAYABLE")
                .reduce((sum, commission) => sum + commission.amountCents, 0);
              const paid = onboarder.commissions
                .filter((commission) => commission.status === "PAID")
                .reduce((sum, commission) => sum + commission.amountCents, 0);
              return (
                <div key={onboarder.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold">{onboarder.name}</p>
                    <p className="text-xs text-slate-500">{onboarder.code} · {onboarder.email}</p>
                  </div>
                  <div className="flex gap-6 text-sm">
                    <div><p className="text-xs text-slate-500">Outstanding</p><p className="font-semibold">{(pending / 100).toFixed(2)} {onboarder.currency}</p></div>
                    <div><p className="text-xs text-slate-500">Paid</p><p className="font-semibold">{(paid / 100).toFixed(2)} {onboarder.currency}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
      <PlatformSchoolForm onboarders={onboarders} />
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Schools ({schools.length})</h2>
        <div className="grid gap-4 xl:grid-cols-2">
          {schools.map((school) => (
            <PlatformSchoolControls key={school.id} school={school} />
          ))}
        </div>
      </section>
    </div>
  );
}
