import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentTenant } from "@/lib/tenant";
import { getSession } from "@/lib/session";
import { LoginForm } from "@/components/login-form";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const tenant = await getCurrentTenant();
  const session = await getSession(tenant.id);
  if (session) redirect(session.role === "PARENT" ? "/portal" : "/dashboard");

  const { next } = await searchParams;
  const showDemo = process.env.NODE_ENV !== "production";

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-slate-900 p-10 text-slate-300 lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-lg font-bold text-white">
            M
          </span>
          <div>
            <p className="font-semibold text-white">{APP_NAME}</p>
            <p className="text-xs text-slate-400">Multi-domain school platform</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h2 className="text-3xl font-semibold text-white">
            Every learner, guardian and school — in one scoped system.
          </h2>
          <ul className="space-y-3 text-sm">
            <li>School department and school data is isolated at query level.</li>
            <li>Sessions are database-backed, hashed at rest and host-only.</li>
            <li>Every record change writes an audit entry.</li>
            <li>Strict CSP, HSTS and rate limits ship switched on.</li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">Tenant: {tenant.slug}</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-lg font-bold text-white">
              M
            </span>
            <p className="font-semibold">{tenant.name}</p>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 mb-6 text-sm text-slate-600">
            {tenant.name} staff portal · <span className="font-mono text-xs">{tenant.slug}</span>
          </p>

          <div className="card card-pad">
            <LoginForm next={next} />
          </div>

          {showDemo ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Development seed accounts</p>
              <p className="mt-1 font-mono">
                admin@kianda.ac.ke · admin@macrobay.app · bursar@kianda.ac.ke · teacher@kianda.ac.ke
              </p>
              <p className="mt-1">
                Password: <span className="font-mono">{process.env.SEED_PASSWORD || "ChangeMe!2026"}</span>
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
