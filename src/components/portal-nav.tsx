"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Megaphone, Settings } from "lucide-react";

export function PortalNav({ unreadMessages }: { unreadMessages: number }) {
  const pathname = usePathname();

  const items = [
    { href: "/portal", label: "Home", icon: Home, badge: 0, exact: true },
    { href: "/portal/messages", label: "Messages", icon: Megaphone, badge: unreadMessages, exact: false },
    { href: "/portal/settings", label: "Preferences", icon: Settings, badge: 0, exact: false },
  ];

  return (
    <nav className="flex gap-1 overflow-x-auto">
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={[
              "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
              active
                ? "bg-emerald-700 text-white"
                : "text-slate-300 hover:bg-slate-800 hover:text-white",
            ].join(" ")}
          >
            <Icon className="size-4" aria-hidden />
            {item.label}
            {item.badge > 0 ? (
              <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-slate-900">
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
