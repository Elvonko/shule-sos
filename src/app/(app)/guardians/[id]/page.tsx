import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, KeyRound, Mail, Phone, ShieldCheck } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { getGuardianWithAccess } from "@/lib/repositories/portal";
import { AccessDenied } from "@/components/access-denied";
import { GuardianInviteForm } from "@/components/guardian-invite-form";
import { MessagingPreferencesForm } from "@/components/messaging-preferences-form";
import { RevokePortalAccessForm } from "@/components/revoke-portal-access-form";
import { updateGuardianMessagingPreferencesAction } from "./actions";

export const metadata: Metadata = { title: "Guardian access" };

function inviteLabel(invite: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}): { label: string; className: string } {
  if (invite.acceptedAt) return { label: "Accepted", className: "bg-emerald-50 text-emerald-700" };
  if (invite.revokedAt) return { label: "Replaced", className: "bg-slate-100 text-slate-600" };
  if (invite.expiresAt.getTime() <= Date.now()) {
    return { label: "Expired", className: "bg-slate-100 text-slate-600" };
  }
  return { label: "Pending", className: "bg-amber-50 text-amber-700" };
}

export default async function GuardianAccessPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "portal:manage")) {
    return <AccessDenied permission="portal:manage" />;
  }

  const { id } = await params;
  const guardian = await getGuardianWithAccess(tenant.id, id);
  if (!guardian) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/guardians"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to guardians
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {guardian.firstName} {guardian.lastName}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Phone className="size-3.5 text-slate-400" aria-hidden />
            <span className="font-mono text-xs">{guardian.phone}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Mail className="size-3.5 text-slate-400" aria-hidden />
            {guardian.email ?? "No email on file"}
          </span>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-slate-400" aria-hidden /> Portal access
          </h2>

          {guardian.user ? (
            <div className="mt-3 space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-sm font-medium text-emerald-800">Active account</p>
                <p className="mt-0.5 text-xs text-emerald-700">
                  {guardian.user.email} · signed in with a parent role · account created{" "}
                  {formatDateTime(guardian.user.createdAt, tenant.timezone)}
                </p>
              </div>
              <RevokePortalAccessForm guardianId={guardian.id} />
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-sm text-slate-600">
                No portal account yet. Create a single-use invitation; the guardian chooses their
                own password when they accept it.
              </p>
              <div className="mt-4">
                <GuardianInviteForm
                  guardianId={guardian.id}
                  defaultEmail={guardian.email ?? ""}
                />
              </div>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="text-sm font-semibold">Learners</h2>
          {guardian.students.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No learners are linked to this guardian.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {guardian.students.map((link) => (
                <li key={link.student.id} className="rounded-lg border border-slate-200 px-3 py-2">
                  <Link
                    className="text-sm font-medium text-emerald-800 hover:underline"
                    href={`/students/${link.student.id}`}
                  >
                    {link.student.firstName} {link.student.lastName}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono">{link.student.admissionNo}</span> ·{" "}
                    {link.student.schoolClass?.name ?? "No class"} ·{" "}
                    {link.relationship.toLowerCase()}
                    {link.isPrimary ? " · primary contact" : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-500">
            Portal access always follows these links. A parent can only see these learners, their
            fee statements and messages addressed to them.
          </p>
        </section>
      </div>

      <section className="card card-pad">
        <h2 className="text-sm font-semibold">Messaging preferences</h2>
        <p className="mt-1 text-xs text-slate-500">
          The portal copy is always posted on approval. These opt-outs only stop the optional SMS
          and WhatsApp copies, either because the guardian asked or because the school recorded
          their request.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
          <span
            className={[
              "badge",
              guardian.smsOptOut
                ? "bg-amber-50 text-amber-700"
                : "bg-emerald-50 text-emerald-700",
            ].join(" ")}
          >
            {guardian.smsOptOut ? "SMS opted out" : "SMS allowed"}
          </span>
          <span
            className={[
              "badge",
              guardian.whatsappOptOut
                ? "bg-amber-50 text-amber-700"
                : "bg-emerald-50 text-emerald-700",
            ].join(" ")}
          >
            {guardian.whatsappOptOut ? "WhatsApp opted out" : "WhatsApp allowed"}
          </span>
        </div>
        <div className="mt-4">
          <MessagingPreferencesForm
            action={updateGuardianMessagingPreferencesAction}
            guardianId={guardian.id}
            smsOptOut={guardian.smsOptOut}
            whatsappOptOut={guardian.whatsappOptOut}
            updatedAt={
              guardian.messagingUpdatedAt
                ? formatDateTime(guardian.messagingUpdatedAt, tenant.timezone)
                : null
            }
            scope="staff"
          />
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4 text-slate-400" aria-hidden /> Recent invitations
          </h2>
        </div>
        {guardian.invites.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No invitations have been created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Email</th>
                  <th className="th">Created</th>
                  <th className="th">Expires</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {guardian.invites.map((invite) => {
                  const status = inviteLabel(invite);
                  return (
                    <tr key={invite.id}>
                      <td className="td">{invite.email}</td>
                      <td className="td text-sm text-slate-500">
                        {formatDateTime(invite.createdAt, tenant.timezone)}
                      </td>
                      <td className="td text-sm text-slate-500">
                        {formatDateTime(invite.expiresAt, tenant.timezone)}
                      </td>
                      <td className="td">
                        <span className={["badge", status.className].join(" ")}>
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
