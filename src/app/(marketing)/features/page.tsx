import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  CheckList,
  Container,
  CtaBand,
  Eyebrow,
  SectionHeading,
} from "@/components/marketing/ui";
import {
  AttendancePanel,
  CapitationPanel,
  FeesPanel,
  PortalPanel,
  SecurityPanel,
  StudentsPanel,
  TimetablePanel,
} from "@/components/marketing/panels";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Every school module in one system: learner records, fees and M-Pesa, attendance, academic-year timetables, parent portal, capitation and tenant-level security.",
};

const anchors = [
  { href: "#students", label: "Students" },
  { href: "#fees", label: "Fees & M-Pesa" },
  { href: "#attendance", label: "Attendance" },
  { href: "#timetable", label: "Timetable" },
  { href: "#portal", label: "Parent portal" },
  { href: "#capitation", label: "Capitation" },
  { href: "#security", label: "Security" },
];

function FeatureSection({
  id,
  eyebrow,
  title,
  description,
  bullets,
  panel,
  reverse = false,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  bullets: ReactNode[];
  panel: ReactNode;
  reverse?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-slate-200 py-16 sm:py-20">
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className={reverse ? "lg:order-2" : undefined}>
            <Eyebrow>{eyebrow}</Eyebrow>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 text-balance">
              {title}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">{description}</p>
            <CheckList className="mt-6" items={bullets} />
          </div>
          <div className={reverse ? "lg:order-1" : undefined}>{panel}</div>
        </div>
      </Container>
    </section>
  );
}

export default function FeaturesPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(44rem 26rem at 8% -10%, rgba(16,185,129,0.15), transparent 62%)",
          }}
        />
        <Container className="relative py-16 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>One system for the whole school</Eyebrow>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 text-balance sm:text-5xl">
              Every module shares one learner record, one fee balance and one audit trail.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              A payment updates the invoice, the statement, the guardian balance and the accounts at
              once. A register updates the class summary. A timetable lesson updates the parent
              portal. Nothing is retyped, and nothing crosses between schools.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/contact" className="btn btn-primary btn-lg">
                Book a free demo
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/pricing" className="btn btn-secondary btn-lg">
                See pricing
              </Link>
            </div>
          </div>

          <nav className="mt-10 flex flex-wrap gap-2" aria-label="Feature sections">
            {anchors.map((anchor) => (
              <a
                key={anchor.href}
                href={anchor.href}
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-800"
              >
                {anchor.label}
              </a>
            ))}
          </nav>
        </Container>
      </section>

      <FeatureSection
        id="students"
        eyebrow="Admissions & records"
        title="One learner record, from admission to alumni."
        description="Search by name or admission number, see the class, the guardians and the fee position on one page. Records are never shared with another school."
        bullets={[
          "Admission numbers validated per school, so they never collide",
          "Guardians linked with relationship and primary contact",
          "Class and academic year history kept, not overwritten",
          "Notes and status changes captured with the actor and timestamp",
        ]}
        panel={<StudentsPanel />}
      />

      <FeatureSection
        id="fees"
        eyebrow="Fees & reconciliation"
        title="The balance is right before the parent asks."
        description="Raise invoices from fee items, take part-payments and reconcile M-Pesa without exporting a spreadsheet. Every movement is a ledger row, not an edited total."
        bullets={[
          "Fee items by class or learner, invoices per term",
          "Cash, bank, cheque, M-Pesa and other channels in one ledger",
          "M-Pesa transactions matched, ignored or retried with a reason",
          "Guardian balances, arrears and statements built from the ledger",
          "No invoice total is ever edited in place — corrections stay auditable",
        ]}
        panel={<FeesPanel />}
        reverse
      />

      <FeatureSection
        id="attendance"
        eyebrow="Daily attendance"
        title="One register per class, per day. Corrected, never duplicated."
        description="Mark the class in one screen. Saving again corrects the day instead of adding a second row, so the summary can be trusted at the end of term."
        bullets={[
          "Present, absent, late and excused, with an optional note",
          "Unique per learner per date at the database level",
          "Class and school summaries for any date range",
          "Parents see the same record through the portal",
        ]}
        panel={<AttendancePanel />}
      />

      <FeatureSection
        id="timetable"
        eyebrow="Timetable"
        title="Versioned by academic year, checked for clashes."
        description="Set your periods, subjects and lessons once per year. The same class and period can hold a different lesson next year, and teacher conflicts are evaluated within the selected year."
        bullets={[
          "Periods validated so they cannot overlap",
          "Class double-booking refused in the same year",
          "Teacher double-booking refused across classes",
          "Year selector on the board, with the current year as default",
          "Parents see their child's class timetable for the current year",
        ]}
        panel={<TimetablePanel />}
        reverse
      />

      <FeatureSection
        id="portal"
        eyebrow="Parent portal"
        title="Answers at home, so the office can work."
        description="Parents sign in through an invite and see only their own children. Balances, attendance and the class timetable are read-only, scoped by the guardian link at query level."
        bullets={[
          "Invite links that expire and can be revoked",
          "Every page resolves the guardian's own children first",
          "Balances and attendance without exposing other learners",
          "Messages from the school, with maker-checker approval",
        ]}
        panel={<PortalPanel />}
      />

      <FeatureSection
        id="capitation"
        eyebrow="Public schools"
        title="Government grants tracked apart from parent fees."
        description="Configure capitation rates per academic year and level, record each tranche, and see expected against received. Grant money never touches an invoice balance."
        bullets={[
          "Rates per year and level, editable with an audit trail",
          "Disbursements recorded with reference, date and term",
          "Expected, received and outstanding by year",
          "Available only to public schools, behind its own permission",
        ]}
        panel={<CapitationPanel />}
        reverse
      />

      <section
        id="security"
        className="relative scroll-mt-24 overflow-hidden bg-slate-900 py-16 sm:py-20"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              "radial-gradient(38rem 22rem at 82% 0%, rgba(16,185,129,0.26), transparent 60%)",
          }}
        />
        <Container className="relative">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-emerald-300 uppercase">
                Security
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white text-balance">
                Tenant isolation at query level, not by convention.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                The host decides the school. Middleware resolves the slug, overwrites any
                client-supplied tenant header, and every repository call receives the tenant id as a
                required argument. There is no “all schools” query in the app path.
              </p>
              <CheckList
                invert
                className="mt-6"
                items={[
                  "Sessions stored in the database and hashed at rest",
                  "RBAC on pages, actions and API routes",
                  "Audit log for every mutation, including the school",
                  "Rate limits on sign-in, invites and public forms",
                  "Nonce-based CSP, X-Frame-Options DENY, nosniff, HSTS",
                  "Security checks run in CI-style scripts against the schema",
                ]}
              />
              <div className="mt-6 inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                <ShieldCheck className="size-4" aria-hidden />
                Cross-tenant IDs are rejected, not silently ignored.
              </div>
            </div>
            <SecurityPanel />
          </div>
        </Container>
      </section>

      <section className="border-t border-slate-200 py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="What's next"
            title="The roadmap stays visible."
            description="We would rather ship fewer modules that hold up under a real term than promise a brochure. These are in progress."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              {
                title: "Exams & report cards",
                body: "CBC and 8-4-4 assessment, marks entry and printable report cards.",
              },
              {
                title: "SMS & WhatsApp",
                body: "Balance reminders and closing-day notices through the channels parents already use.",
              },
              {
                title: "Payroll & stores",
                body: "Staff payroll, inventory and the school's books, sharing the same audit trail.",
              },
            ].map((item) => (
              <div key={item.title} className="card card-pad">
                <span className="badge bg-amber-100 text-amber-800">In progress</span>
                <h3 className="mt-3 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand
        title="Walk through the modules with your own numbers."
        description="We will open a demo school, add a learner, raise an invoice, match a payment, mark a register and publish a timetable — live."
        primaryHref="/contact"
        primaryLabel="Book a free demo"
        secondaryHref="/pricing"
        secondaryLabel="See pricing"
      />
    </>
  );
}
