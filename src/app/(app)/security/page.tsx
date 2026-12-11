import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { RATE_LIMITS } from "@/lib/rate-limit";

export const metadata: Metadata = { title: "Security" };

const controls: Array<[string, string]> = [
  ["Transport", "HSTS for one year with includeSubDomains + preload (production). HTTP is redirected by the platform."],
  ["Content Security Policy", "Per-request nonce, 'strict-dynamic' scripts, no object-src, frame-ancestors 'none', form-action 'self'."],
  ["Clickjacking", "X-Frame-Options: DENY and CSP frame-ancestors 'none'."],
  ["MIME sniffing", "X-Content-Type-Options: nosniff. Cross-origin isolation headers set."],
  ["Session cookie", "__Host-sid in production: HttpOnly, Secure, SameSite=Lax, host-only, path=/."],
  ["Session storage", "Opaque 256-bit token; only its SHA-256 hash is stored. Logout deletes the row."],
  ["Password storage", "scrypt (N=16384, r=8, p=1), 16-byte random salt, timing-safe comparison."],
  ["Password policy", "12–128 characters with upper, lower, digit and symbol; common words and email names rejected."],
  ["Login throttling", `${RATE_LIMITS.loginPerIdentity.limit} attempts per identity and ${RATE_LIMITS.loginPerIp.limit} per IP per 15 minutes.`],
  ["Tenant isolation", "Tenant is resolved from the host, never from the body. Every scoped query includes tenantId."],
  ["Authorization", "Role permissions are checked inside each server action, not just in the UI."],
  ["Audit trail", "Sign-in success/failure, student and guardian writes, with actor, IP and user agent."],
  ["Input validation", "Zod schemas on every action; 1 MB server-action body limit."],
  ["Disclosure", "X-Powered-By disabled; database errors are replaced with safe messages."],
];

export default async function SecurityPage() {
  const { tenant, session } = await requireSession();
  const production = process.env.NODE_ENV === "production";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Security posture</h1>
        <p className="mt-1 text-sm text-slate-600">
          Controls enforced by this build for {tenant.name}. Values reflect the running configuration.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Environment</p>
          <p className="mt-1 text-lg font-semibold">{production ? "Production" : "Development"}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Your role</p>
          <p className="mt-1 text-lg font-semibold">{session.role}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Session</p>
          <p className="mt-1 font-mono text-sm">{session.sessionId.slice(0, 16)}…</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <ul className="divide-y divide-slate-100">
          {controls.map(([name, detail]) => (
            <li key={name} className="flex gap-3 px-5 py-4">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-slate-900">{name}</p>
                <p className="mt-0.5 text-sm text-slate-600">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="card card-pad text-sm text-slate-600">
        <p className="font-semibold text-slate-900">Before production</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Move the rate limiter to Redis so limits hold across instances.</li>
          <li>Switch Prisma to PostgreSQL and run migrations, not <code className="rounded bg-slate-100 px-1">db push</code>.</li>
          <li>Serve behind TLS and set <code className="rounded bg-slate-100 px-1">APP_DOMAIN</code> / <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_APP_DOMAIN</code>.</li>
          <li>Rotate the seeded passwords and add MFA before onboarding real schools.</li>
          <li>Add backups, restore drills and an outbound-message approval workflow.</li>
        </ul>
      </div>
    </div>
  );
}
