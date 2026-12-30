import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { listSchools } from "@/lib/repositories/platform";
import { PlatformSchoolForm } from "@/components/platform-school-form";
import { PlatformSchoolControls } from "@/components/platform-school-controls";

export const metadata: Metadata = { title: "School administration" };

export default async function PlatformSchoolsPage() {
  const context = await requireSession();
  if (!context.session.user.isSuperAdmin) notFound();
  const schools = await listSchools();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">School administration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create schools, set up initial records, suspend access, and control enabled modules.
        </p>
      </div>
      <PlatformSchoolForm />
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
