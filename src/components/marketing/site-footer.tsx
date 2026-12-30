import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { Container } from "@/components/marketing/ui";

const product = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Book a demo" },
  { href: "/login", label: "Staff sign in" },
];

const modules = [
  { href: "/features#students", label: "Admissions & records" },
  { href: "/features#fees", label: "Fees & M-Pesa" },
  { href: "/features#attendance", label: "Attendance" },
  { href: "/features#timetable", label: "Timetable" },
  { href: "/features#portal", label: "Parent portal" },
  { href: "/features#capitation", label: "Capitation" },
];

const company = [
  { href: "/features#security", label: "Security" },
  { href: "/contact", label: "Support" },
  { href: "/contact#faq", label: "FAQ" },
  { href: "/pricing#packs", label: "Compare packs" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <Container className="py-12 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-base font-bold text-white">
                M
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-semibold tracking-tight text-slate-900">
                  {APP_NAME}
                </span>
                <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                  School Management ERP
                </span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600">
              One secure, School Management System for admissions, fees, attendance, timetables and
              the parent portal. Built for schools.
            </p>
            <div className="mt-5 space-y-2 text-sm text-slate-600">
              <a href="mailto:hello@macrobay.app" className="flex items-center gap-2 hover:text-emerald-800">
                <Mail className="size-4 text-slate-400" aria-hidden />
                hello@macrobay.app
              </a>
              <a href="tel:+254700123456" className="flex items-center gap-2 hover:text-emerald-800">
                <Phone className="size-4 text-slate-400" aria-hidden />
                +254 720 297 863
              </a>
              <p className="flex items-center gap-2">
                <MapPin className="size-4 text-slate-400" aria-hidden />
                Kisii, Kenya
              </p>
            </div>
          </div>

          {[
            { title: "Product", links: product },
            { title: "Modules", links: modules },
            { title: "Company", links: company },
          ].map((column) => (
            <div key={column.title}>
              <p className="text-xs font-semibold tracking-[0.18em] text-slate-500 uppercase">
                {column.title}
              </p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-slate-600 transition hover:text-emerald-800"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>Schools-isolated by design</span>
            <span className="hidden size-1 rounded-full bg-slate-300 sm:block" />
            <span>it is M-Pesa ready</span>
            <span className="hidden size-1 rounded-full bg-slate-300 sm:block" />
            <span>Every change is audited</span>
          </p>
        </div>
      </Container>
    </footer>
  );
}
