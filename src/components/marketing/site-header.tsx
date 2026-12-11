"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

const links = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-base font-bold text-white shadow-sm">
            S
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-slate-900">
              {APP_NAME}
            </span>
            <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              School Operating System
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={[
                "rounded-lg px-3 py-2 text-sm font-medium transition",
                isActive(link.href)
                  ? "bg-emerald-50 text-emerald-800"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              ].join(" ")}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className="btn btn-secondary">
            Staff sign in
          </Link>
          <Link href="/contact" className="btn btn-primary">
            Book a demo
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <button
          type="button"
          className="btn btn-secondary md:hidden"
          aria-expanded={open}
          aria-controls="marketing-mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </div>

      {open ? (
        <div id="marketing-mobile-nav" className="border-t border-slate-200 bg-white md:hidden">
          <nav className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6" aria-label="Mobile">
            <div className="flex flex-col gap-1">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  className={[
                    "rounded-lg px-3 py-2.5 text-sm font-medium",
                    isActive(link.href)
                      ? "bg-emerald-50 text-emerald-800"
                      : "text-slate-700 hover:bg-slate-100",
                  ].join(" ")}
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 grid gap-2">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="btn btn-secondary w-full"
              >
                Staff sign in
              </Link>
              <Link
                href="/contact"
                onClick={() => setOpen(false)}
                className="btn btn-primary w-full"
              >
                Book a demo
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
