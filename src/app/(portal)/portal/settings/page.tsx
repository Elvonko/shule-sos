import type { Metadata } from "next";
import { BellRing } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getPortalGuardian } from "@/lib/repositories/portal";
import { MessagingPreferencesForm } from "@/components/messaging-preferences-form";
import { updatePortalMessagingPreferencesAction } from "../actions";

export const metadata: Metadata = { title: "Message preferences" };

export default async function PortalSettingsPage() {
  const { tenant, session } = await requireSession();
  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Message preferences</h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose whether {tenant.name} may also send SMS or WhatsApp copies of school
          announcements to {guardian.phone}.
        </p>
      </div>

      <section className="card card-pad">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BellRing className="size-4 text-slate-400" aria-hidden /> Outbound copies
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Announcements are always published in this portal. Opting out only stops the optional
          SMS and WhatsApp copies. The school cannot use a channel you turn off here.
        </p>
        <div className="mt-4">
          <MessagingPreferencesForm
            action={updatePortalMessagingPreferencesAction}
            smsOptOut={guardian.smsOptOut}
            whatsappOptOut={guardian.whatsappOptOut}
            updatedAt={
              guardian.messagingUpdatedAt
                ? formatDateTime(guardian.messagingUpdatedAt, tenant.timezone)
                : null
            }
            scope="portal"
          />
        </div>
      </section>

      <p className="text-xs text-slate-500">
        Your number on file is <span className="font-mono">{guardian.phone}</span>. To change it,
        contact the school office so they can verify the new number.
      </p>
    </div>
  );
}
