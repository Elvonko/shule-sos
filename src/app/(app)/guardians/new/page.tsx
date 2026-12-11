import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { GuardianForm } from "@/components/guardian-form";
import { createGuardianAction } from "../actions";

export const metadata: Metadata = { title: "Add guardian" };

export default async function NewGuardianPage() {
  await requirePermission("guardians:write");

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/guardians">
        <ArrowLeft className="size-4" aria-hidden /> Back to guardians
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add a guardian</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create the contact first, then link them to a learner from the student page.
        </p>
      </div>
      <div className="card card-pad">
        <GuardianForm action={createGuardianAction} />
      </div>
    </div>
  );
}
