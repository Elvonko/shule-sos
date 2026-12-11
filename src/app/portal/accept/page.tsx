import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentTenant } from "@/lib/tenant";
import { findInviteByToken } from "@/lib/portal-invite";
import { APP_NAME } from "@/lib/brand";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Activate portal access" };

const INVALID_MESSAGES: Record<string, string> = {
  accepted: "This invitation has already been used. Sign in with the password you created.",
  revoked: "This invitation was replaced by a newer one. Use the latest link from the school.",
  expired: "This invitation has expired. Ask the school office to send a new one.",
  linked: "This guardian already has portal access. Sign in instead.",
};

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const tenant = await getCurrentTenant();
  const { token } = await searchParams;
  const invite = token ? await findInviteByToken(tenant.id, token) : null;

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-lg font-bold text-white">
            S
          </span>
          <div>
            <p className="font-semibold text-slate-900">{APP_NAME}</p>
            <p className="text-xs text-slate-500">{tenant.name} parent portal</p>
          </div>
        </div>

        <div className="card card-pad">
          {invite?.state === "valid" ? (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Activate portal access</h1>
              <p className="mt-1 mb-5 text-sm text-slate-600">
                Hello {invite.guardian.firstName} {invite.guardian.lastName}. Create a password to
                view your learners&apos; fees and school messages.
              </p>
              <AcceptInviteForm token={token ?? ""} email={invite.email} />
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Invitation not valid</h1>
              <p className="mt-2 text-sm text-slate-600">
                {invite ? INVALID_MESSAGES[invite.state] ?? "This invitation cannot be used." : "This invitation link is incomplete or does not belong to this school."}
              </p>
              <Link className="btn btn-primary mt-6" href="/login">
                Go to sign in
              </Link>
            </>
          )}
        </div>

        <p className="mt-4 text-center text-xs text-slate-500">
          Invitation links are single-use and expire after seven days.
        </p>
      </div>
    </main>
  );
}
