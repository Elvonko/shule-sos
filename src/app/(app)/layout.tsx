import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { Nav } from "@/components/nav";
import { ROLE_LABELS, permissionsFor } from "@/lib/rbac";
import { APP_DOMAIN } from "@/lib/brand";
import { signOutAction } from "./actions";
import { getSchoolFeatures } from "@/lib/repositories/platform";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { tenant, session } = await requireSession();
  // Parents get the portal shell, never the staff workspace.
  if (session.role === "PARENT") redirect("/portal");
  const permissions = permissionsFor(session.role);
  const features = await getSchoolFeatures(tenant.id);

  return (
    <div className="min-h-dvh md:flex">
      <aside className="bg-slate-900 md:w-64 md:shrink-0">
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-600 font-bold text-white">
            M
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{tenant.name}</p>
            <p className="truncate text-xs text-slate-400">
              {tenant.slug}.{APP_DOMAIN}
            </p>
          </div>
        </div>
        <Nav
          permissions={permissions}
          isSuperAdmin={session.user.isSuperAdmin}
          features={features}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{tenant.name}</p>
            <p className="text-xs text-slate-500">
              {tenant.currency} · {tenant.timezone}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">
                {session.user.firstName} {session.user.lastName}
              </p>
              <p className="text-xs text-slate-500">{ROLE_LABELS[session.role]}</p>
            </div>
            <form action={signOutAction}>
              <button className="btn btn-secondary" type="submit">
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <footer className="px-6 pb-6 text-xs text-slate-400">
          Role {session.role} · session {session.sessionId.slice(0, 8)} · changes are audited
        </footer>
      </div>
    </div>
  );
}
