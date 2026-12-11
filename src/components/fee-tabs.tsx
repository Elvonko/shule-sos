"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/fees", label: "Overview", exact: true },
  { href: "/fees/items", label: "Fee items", exact: false },
  { href: "/fees/invoices", label: "Invoices", exact: false },
  { href: "/fees/payments", label: "Payments", exact: false },
  { href: "/fees/reconciliation", label: "Reconciliation", exact: false },
];

export function FeeTabs() {
  const pathname = usePathname();

  return (
    <div className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={[
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition",
              active
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
            ].join(" ")}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
