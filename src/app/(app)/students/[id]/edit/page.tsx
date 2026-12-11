import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getStudent } from "@/lib/repositories/students";
import { listReferenceData } from "@/lib/repositories/overview";
import { StudentForm } from "@/components/student-form";
import { toDateInput } from "@/lib/format";
import { updateStudentAction } from "../../actions";

export const metadata: Metadata = { title: "Edit student" };

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant } = await requirePermission("students:write");
  const { id } = await params;
  const [student, refs] = await Promise.all([
    getStudent(tenant.id, id),
    listReferenceData(tenant.id),
  ]);
  if (!student) notFound();

  const action = updateStudentAction.bind(null, student.id);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href={`/students/${student.id}`}>
        <ArrowLeft className="size-4" aria-hidden /> Back to student
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Edit student</h1>
        <p className="mt-1 text-sm text-slate-600">{student.firstName} {student.lastName} · {student.admissionNo}</p>
      </div>
      <div className="card card-pad">
        <StudentForm
          action={action}
          references={refs}
          submitLabel="Save changes"
          initial={{
            admissionNo: student.admissionNo,
            firstName: student.firstName,
            middleName: student.middleName ?? "",
            lastName: student.lastName,
            gender: student.gender,
            dateOfBirth: toDateInput(student.dateOfBirth),
            status: student.status,
            campusId: student.campusId ?? "",
            schoolClassId: student.schoolClassId ?? "",
            academicYearId: student.academicYearId ?? "",
            notes: student.notes ?? "",
          }}
        />
      </div>
    </div>
  );
}
