import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SchoolMpesaSettingsForm } from "@/components/school-mpesa-settings-form";

export const metadata: Metadata = { title: "School settings" };

export default async function SchoolSettingsPage() {
  const context = await requirePermission("settings:read");
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: context.tenant.id },
    select: {
      mpesaEnabled: true,
      mpesaShortCode: true,
      mpesaConsumerKey: true,
      mpesaConsumerSecret: true,
      mpesaPasskey: true,
    },
  });
  const canWrite = await import("@/lib/rbac").then(({ can }) =>
    can(context.session.role, "settings:write"),
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">School settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure payment and integration settings for {context.tenant.name}.
        </p>
      </div>
      {canWrite ? (
        <SchoolMpesaSettingsForm
          enabled={tenant.mpesaEnabled}
          shortCode={tenant.mpesaShortCode ?? ""}
          hasCredentials={
            !!tenant.mpesaConsumerKey &&
            !!tenant.mpesaConsumerSecret &&
            !!tenant.mpesaPasskey
          }
        />
      ) : (
        <div className="card card-pad text-sm text-slate-600">
          M-Pesa is {tenant.mpesaEnabled ? "enabled" : "disabled"}
          {tenant.mpesaShortCode ? ` for PayBill ${tenant.mpesaShortCode}` : ""}.
          You need settings write permission to change this configuration.
        </div>
      )}
    </div>
  );
}
