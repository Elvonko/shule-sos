import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function AccessDenied({ permission }: { permission: string }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-red-50 text-red-600">
        <ShieldAlert className="size-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-xl font-semibold">Access denied</h1>
      <p className="mt-2 text-sm text-slate-600">
        Your role does not include <code className="rounded bg-slate-100 px-1.5 py-0.5">{permission}</code>.
        Ask a school administrator if you need it.
      </p>
      <Link className="btn btn-secondary mt-6" href="/dashboard">
        Back to dashboard
      </Link>
    </div>
  );
}
