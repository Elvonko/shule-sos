import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Landmark,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
} from "lucide-react";
import { getCurrentTenant, getResolvedTenantSlug } from "@/lib/tenant";
import { getSession } from "@/lib/session";
import {
  CheckList,
  Container,
  CtaBand,
  Eyebrow,
  SectionHeading,
  Stat,
} from "@/components/marketing/ui";
import {
  AttendancePanel,
  FeesPanel,
  SecurityPanel,
  TimetablePanel,
} from "@/components/marketing/panels";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "School management system for Kenyan schools",
  description:
    "Admissions, finance, M-Pesa, attendance, timetables and the parent portal in one secure school management system. School-isolated, audited, built for schools.",
};

const modules = [
  {
    href: "/features#students",
    icon: UserRound,
    title: "Admissions & learner records",
    body: "One record per learner, linked parent/guardians, class history and admission numbers that never collide.",
  },
  {
    href: "/features#fees",
    icon: Wallet,
    title: "Fees & M-Pesa",
    body: "Invoices, part-payments, arrears and statements. M-Pesa transactions matched to the right learner.",
  },
  {
    href: "/features#attendance",
    icon: ClipboardCheck,
    title: "Attendance",
    body: "One register per class per day, corrected in place. Class and school summaries at the end of each day.",
  },
  {
    href: "/features#timetable",
    icon: CalendarClock,
    title: "Timetable",
    body: "Versioned by academic year, with class and teacher clash checks before a lesson can be saved.",
  },
  {
    href: "/features#portal",
    icon: Sparkles,
    title: "Parent portal",
    body: "Balances, attendance and the class timetable, scoped to the guardian's own children only.",
  },
  {
    href: "/features#capitation",
    icon: Landmark,
    title: "Capitation",
    body: "Government grant rates, tranches and receipts for public schools, kept separate from fee balances.",
  },
] as const;

const promises = [
  "Every request is automatically linked to the right school",
  "User login sessions are securely stored in the database, protected so passwords and session details cannot be easily read",
  "Role checks on pages and inside every server action",
  "One audit row for every change, with the actor and the school",
  "Rate limits on sign-in, writes and public forms",
  "Extra security measures protect the website from attacks, and all payment notifications from M-Pesa are checked to make sure they are genuine before being accepted.",
];

export default async function HomePage() {
  // A school subdomain is still the staff app. The bare product domain is the
  // marketing site, so the same Next.js app serves both without a second host.
  const slug = await getResolvedTenantSlug();
  if (slug) {
    const tenant = await getCurrentTenant();
    const session = await getSession(tenant.id);
    redirect(session ? (session.role === "PARENT" ? "/portal" : "/dashboard") : "/login");
  }

  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(48rem 28rem at 12% -10%, rgba(16,185,129,0.16), transparent 62%), radial-gradient(36rem 22rem at 95% 0%, rgba(15,118,110,0.10), transparent 60%)",
          }}
        />
        <Container className="relative py-16 sm:py-20 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <div>
              <span className="badge border border-emerald-200 bg-emerald-50 text-emerald-800">
                Built for schools · M-Pesa native
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-900 text-balance sm:text-5xl lg:text-6xl">
                Run the whole school from one secure system.
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
                Fees matched to the right learner the moment a parent pays. Registers closed before
                the bell. Timetables that refuse a clash. Parents answered without a single phone
                call. That is a normal term with {APP_NAME}.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/contact" className="btn btn-primary btn-lg">
                  Book a free demo
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link href="/features" className="btn btn-secondary btn-lg">
                  See what it does
                </Link>
              </div>

              <p className="mt-4 text-xs text-slate-500">
                Most schools are onboarded in under a week. No card required for the demo.
              </p>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-slate-200 pt-6">
                <Stat value="1" label="login for staff" detail="No module hopping" />
                <Stat value="100%" label="tenant-scoped" detail="Queries by design" />
                <Stat value="3" label="payment channels" detail="M-Pesa, bank, cash" />
              </div>
            </div>

            <div className="relative">
              <FeesPanel />
              <div className="absolute -bottom-6 -left-4 hidden w-56 rounded-xl border border-slate-200 bg-white p-4 shadow-lg shadow-slate-900/10 sm:block">
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Today
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">Registers complete</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-[92%] rounded-full bg-emerald-600" />
                </div>
                <p className="mt-2 text-xs text-slate-500">12 of 13 classes submitted</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-b border-slate-200 bg-slate-50">
        <Container className="py-8">
          <div className="flex flex-col items-start justify-between gap-4 text-sm text-slate-600 sm:flex-row sm:items-center">
            <p className="font-medium text-slate-900">
              Designed with bursars, school deputies and parents — not just developers.
            </p>
            <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span>Unlimited staff users</span>
              <span className="hidden size-1 rounded-full bg-slate-300 sm:block" />
              <span>CBC friendly</span>
              <span className="hidden size-1 rounded-full bg-slate-300 sm:block" />
              <span>Your data is protected and stays yours</span>
            </p>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="The modules"
            title="Everything the office retypes, typed once."
            description="Learner records feed invoices. Payments feed balances and statements. Registers feed summaries. The timetable feeds the parent portal. Nothing is entered twice, and nothing leaks between schools."
          />

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((module) => (
              <Link
                key={module.href}
                href={module.href}
                className="group card card-pad transition hover:border-emerald-300 hover:shadow-md"
              >
                <span className="grid size-10 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                  <module.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{module.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{module.body}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
                  Explore
                  <ArrowRight
                    className="size-3.5 transition group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y border-slate-200 bg-slate-50 py-16 sm:py-20">
        <Container>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <Eyebrow>Fees that close themselves</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 text-balance sm:text-4xl">
                The payment is automatically matched to the correct student, the school fee balance is accurately updated, and the parent receives an immediate notification confirming the payment and showing the remaining balance.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Whether a parent pays school fees in cash at the school office or through M-Pesa, the system automatically updates the student's invoice, payment statement, parent's outstanding balance, and the school's financial records. Parents can also pay in instalments, and the system keeps track of every partial payment until the full balance is cleared.
              </p>
              <CheckList
                className="mt-6"
                items={[
                  "Invoices built from fee items, per class or per learner",
                  "M-Pesa messages matched, ignored or retried — with an audit trail",
                  "Arrears and balances per learner, per guardian and per class",
                  "Receipts and statements parents can actually read",
                ]}
              />
              <Link
                href="/features#fees"
                className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
              >
                See the fees module
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <FeesPanel />
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="lg:order-2">
              <Eyebrow>Attendance & timetable</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 text-balance sm:text-4xl">
                The register closes before the bell, and the timetable refuses a clash.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Mark a class once. Correcting a mistake updates the same day instead of adding a
                duplicate. Lessons are versioned by academic year, so last year's timetable is still
                there when you need it.
              </p>
              <CheckList
                className="mt-6"
                items={[
                  "Present, absent, late and excused — with a note",
                  "Per-class and per-school attendance summaries",
                  "Subject and period setup with overlap validation",
                  "Teacher double-booking refused within the academic year",
                ]}
              />
              <Link
                href="/features#timetable"
                className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
              >
                See the timetable module
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <div className="grid gap-4 lg:order-1">
              <AttendancePanel />
              <TimetablePanel />
            </div>
          </div>
        </Container>
      </section>

      <section className="relative overflow-hidden bg-slate-900 py-16 sm:py-20">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              "radial-gradient(38rem 22rem at 80% 0%, rgba(16,185,129,0.26), transparent 60%), radial-gradient(30rem 18rem at 0% 100%, rgba(5,150,105,0.18), transparent 60%)",
          }}
        />
        <Container className="relative">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <ShieldCheck className="size-8 text-emerald-400" aria-hidden />
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white text-balance sm:text-4xl">
                Security is the architecture, not a settings page.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                Every school gets its own subdomain. The tenant is resolved once, from the host, and
                then forced onto every read and write. A forged header or a guessed ID cannot move
                data between schools.
              </p>
              <CheckList invert className="mt-6" items={promises} />
            </div>
            <SecurityPanel />
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <Eyebrow>A term with the system</Eyebrow>
              <blockquote className="mt-4">
                <p className="text-2xl leading-snug font-medium text-slate-900 text-balance sm:text-3xl">
                  “Fee reconciliation used to take a full day after the bank statement arrived. Now
                  the M-Pesa messages are matched before we open the office, and the parents stop
                  calling to ask.”
                </p>
                <footer className="mt-5 text-sm text-slate-600">
                  <span className="font-semibold text-slate-900">Bursar</span> · Kianda School demo
                  tenant
                </footer>
              </blockquote>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
              <p className="text-sm font-semibold text-slate-900">What changes in week one</p>
              <ol className="mt-4 space-y-4">
                {[
                  "Import learners and guardians, or add them as they arrive.",
                  "Set the fee items and raise the term's invoices.",
                  "Publish the timetable and open the parent portal.",
                  "Watch balances, registers and arrears come together in one dashboard.",
                ].map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-700 text-xs font-semibold text-white">
                      {index + 1}
                    </span>
                    <span className="text-sm leading-relaxed text-slate-600">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        title="See it with your own school's data."
        description="Twenty minutes, screen shared, no preparation needed. We will show you fees, a register, the timetable and the parent view using learners like yours."
        primaryHref="/contact"
        primaryLabel="Book a free demo"
        secondaryHref="/pricing"
        secondaryLabel="See pricing"
      />
    </>
  );
}
