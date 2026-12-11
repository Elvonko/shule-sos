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
} from "lucide-react";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: null },
  { href: "/students", label: "Students", icon: Users, permission: null },
  { href: "/attendance", label: "Attendance", icon: ClipboardCheck, permission: "attendance:read" },
  { href: "/timetable", label: "Timetable", icon: CalendarClock, permission: "timetable:read" },
  { href: "/guardians", label: "Guardians", icon: UserRound, permission: null },
  { href: "/fees", label: "Fees", icon: Wallet, permission: "fees:read" },
  { href: "/capitation", label: "Capitation", icon: Landmark, permission: "capitation:read" },
  { href: "/messages", label: "Messages", icon: Megaphone, permission: "messages:read" },
  { href: "/admin/blog", label: "Blog CMS", icon: BookOpen, permission: "blog:read" },
  { href: "/audit", label: "Audit log", icon: ScrollText, permission: "audit:read" },
  { href: "/security", label: "Security", icon: ShieldCheck, permission: null },
] as const;

export function Nav({ permissions }: { permissions: string[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:mt-4 md:flex-col md:overflow-visible">
      {items
        .filter((item) => !item.permission || permissions.includes(item.permission))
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
