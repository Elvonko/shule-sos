import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listReferenceData } from "@/lib/repositories/overview";
import { StudentForm } from "@/components/student-form";
import { createStudentAction } from "../actions";

export const metadata: Metadata = { title: "Add student" };

export default async function NewStudentPage() {
  const { tenant } = await requirePermission("students:write");
  const refs = await listReferenceData(tenant.id);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/students">
        <ArrowLeft className="size-4" aria-hidden /> Back to students
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add a student</h1>
        <p className="mt-1 text-sm text-slate-600">The record is scoped to {tenant.name}. Admission number must be unique within this school.</p>
      </div>
      <div className="card card-pad">
        <StudentForm action={createStudentAction} references={refs} submitLabel="Create student" />
      </div>
    </div>
  );
}
