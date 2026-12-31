"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserRound,
  Wallet,
  ScrollText,
  ShieldCheck,
  Megaphone,
  ClipboardCheck,
  Landmark,
  CalendarClock,
  BookOpen,
  Building2,
  Settings,
} from "lucide-react";
import type { SchoolFeature } from "@/lib/features";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: null, feature: null },
  { href: "/students", label: "Students", icon: Users, permission: null, feature: "students" as SchoolFeature },
  { href: "/attendance", label: "Attendance", icon: ClipboardCheck, permission: "attendance:read", feature: "attendance" as SchoolFeature },
  { href: "/timetable", label: "Timetable", icon: CalendarClock, permission: "timetable:read", feature: "timetable" as SchoolFeature },
  { href: "/guardians", label: "Guardians", icon: UserRound, permission: null, feature: "guardians" as SchoolFeature },
  { href: "/fees", label: "Fees", icon: Wallet, permission: "fees:read", feature: "fees" as SchoolFeature },
  { href: "/capitation", label: "Capitation", icon: Landmark, permission: "capitation:read", feature: "capitation" as SchoolFeature },
  { href: "/messages", label: "Messages", icon: Megaphone, permission: "messages:read", feature: "messages" as SchoolFeature },
  { href: "/admin/blog", label: "Blog CMS", icon: BookOpen, permission: "blog:read", feature: null },
  { href: "/audit", label: "Audit log", icon: ScrollText, permission: "audit:read", feature: null },
  { href: "/security", label: "Security", icon: ShieldCheck, permission: null, feature: null },
  { href: "/settings", label: "Settings", icon: Settings, permission: "settings:read", feature: null },
] as const;

export function Nav({
  permissions,
  isSuperAdmin = false,
  features = {},
}: {
  permissions: string[];
  isSuperAdmin?: boolean;
  features?: Partial<Record<SchoolFeature, boolean>>;
}) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:mt-4 md:flex-col md:overflow-visible">
      {isSuperAdmin ? (
        <Link
          href="/platform/schools"
          aria-current={pathname.startsWith("/platform") ? "page" : undefined}
          className={[
            "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
            pathname.startsWith("/platform")
              ? "bg-emerald-600 text-white"
              : "text-slate-300 hover:bg-slate-800 hover:text-white",
          ].join(" ")}
        >
          <Building2 className="size-4" aria-hidden />
          Schools
        </Link>
      ) : null}
      {items
        .filter((item) => (!item.permission || permissions.includes(item.permission)))
        .filter((item) => !item.feature || features[item.feature] !== false)
        .map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={[
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
                active
                  ? "bg-emerald-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white",
              ].join(" ")}
            >
              <Icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
