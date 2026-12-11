import { LogOut } from "lucide-react";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import {
  countUnreadPortalMessages,
  getPortalGuardian,
} from "@/lib/repositories/portal";
import { PortalNav } from "@/components/portal-nav";
import { signOutPortalAction } from "./actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { tenant, session } = await requireSession();
  if (session.role !== "PARENT") redirect("/dashboard");

  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="card card-pad">
          <h1 className="text-xl font-semibold">Portal access is not linked</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account has no guardian record at {tenant.name}. Ask the school office to
            send you a new invitation.
          </p>
          <form action={signOutPortalAction} className="mt-6">
            <button className="btn btn-secondary" type="submit">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </main>
    );
  }

  const unreadMessages = await countUnreadPortalMessages(
    tenant.id,
    guardian.id,
    session.user.id,
  );

  return (
    <div className="min-h-dvh">
      <header className="bg-slate-900 text-slate-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-emerald-600 font-bold text-white">
              S
            </span>
            <div>
              <p className="text-sm font-semibold text-white">{tenant.name}</p>
              <p className="text-xs text-slate-400">Parent portal</p>
            </div>
          </div>

          <PortalNav unreadMessages={unreadMessages} />

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-white">
                {session.user.firstName} {session.user.lastName}
              </p>
              <p className="text-xs text-slate-400">Parent</p>
            </div>
            <form action={signOutPortalAction}>
              <button className="btn btn-secondary" type="submit">
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>

      <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-slate-400">
        Signed in as {session.user.email} · session {session.sessionId.slice(0, 8)} · access is
        limited to your linked learners
      </footer>
    </div>
  );
}
