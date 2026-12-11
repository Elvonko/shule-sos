import type { Metadata } from "next";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — School management for Kenya`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    "One secure system for admissions, fees, M-Pesa reconciliation, attendance, timetables and the parent portal. Built for Kenyan schools, isolated per school by design.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME} — School management for Kenya`,
    description:
      "Fees, attendance, timetables and the parent portal in one tenant-isolated system.",
  },
  twitter: { card: "summary_large_image" },
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
