import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listFeeItems } from "@/lib/repositories/fees";
import { listReferenceData } from "@/lib/repositories/overview";
import { formatMoney } from "@/lib/money";
import { FeeTabs } from "@/components/fee-tabs";
import { FeeItemForm } from "@/components/fee-item-form";
import { AccessDenied } from "@/components/access-denied";
import { createFeeItemAction, toggleFeeItemAction } from "../actions";

export const metadata: Metadata = { title: "Fee items" };

export default async function FeeItemsPage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const canWrite = can(session.role, "fees:write");
  const [items, references] = await Promise.all([
    listFeeItems(tenant.id),
    canWrite ? listReferenceData(tenant.id) : Promise.resolve({ academicYears: [], classes: [], campuses: [] }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Fee items</h1>
        <p className="mt-1 text-sm text-slate-600">
          Reusable charges that make up an invoice. Scope an item to a class, a year, or both.
        </p>
      </div>

      <FeeTabs />

      {canWrite ? (
        <section className="card card-pad">
          <h2 className="text-sm font-semibold">Add a fee item</h2>
          <div className="mt-4">
            <FeeItemForm
              action={createFeeItemAction}
              academicYears={references.academicYears.map((y) => ({ id: y.id, name: y.name }))}
              classes={references.classes.map((c) => ({ id: c.id, name: c.name }))}
              currency={tenant.currency}
            />
          </div>
        </section>
      ) : null}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">{items.length} fee item{items.length === 1 ? "" : "s"}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Item</th>
                <th className="th">Amount</th>
                <th className="th">Scope</th>
                <th className="th">Used on</th>
                <th className="th">Status</th>
                <th className="th"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {items.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={6}>No fee items yet.</td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="td font-medium text-slate-900">{item.name}</td>
                    <td className="td font-mono">{formatMoney(item.amountCents, item.currency)}</td>
                    <td className="td text-sm">
                      {item.schoolClass?.name ?? "All classes"} · {item.academicYear?.name ?? "Any year"}
                    </td>
                    <td className="td text-sm text-slate-500">{item._count.invoiceLines} line{item._count.invoiceLines === 1 ? "" : "s"}</td>
                    <td className="td">
                      <span className={["badge", item.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"].join(" ")}>
                        {item.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="td text-right">
                      {canWrite ? (
                        <form action={toggleFeeItemAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="active" value={item.active ? "false" : "true"} />
                          <button className="text-xs font-medium text-slate-600 hover:underline" type="submit">
                            {item.active ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
