import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import {
  CheckList,
  Container,
  CtaBand,
  Eyebrow,
  Faq,
  SectionHeading,
} from "@/components/marketing/ui";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Pay per learner, per term. Start with the fees office, the classroom or both. Unlimited staff users, secure hosting and Nairobi support included.",
};

const packs = [
  {
    name: "Finance",
    price: "KES 60",
    unit: "per learner / term",
    blurb: "For schools that need the finance side under control first.",
    features: [
      "Learner and guardian records",
      "Fee items and term invoices",
      "Payments and part-payments",
      "M-Pesa reconciliation",
      "Statements and arrears",
      "Audit log and roles",
    ],
    highlighted: false,
  },
  {
    name: "Classroom",
    price: "KES 80",
    unit: "per learner / term",
    blurb: "For schools focused on the register and the timetable.",
    features: [
      "Learner and guardian records",
      "Daily attendance register",
      "Attendance summaries",
      "Subjects and periods",
      "Academic-year timetables",
      "Clash detection",
    ],
    highlighted: false,
  },
  {
    name: "Complete",
    price: "KES 100",
    unit: "per learner / term",
    blurb: "The whole office, the classroom and the parent portal.",
    features: [
      "Everything in Fees Office and Classroom",
      "Parent portal with invite links",
      "School messaging with maker-checker",
      "Capitation for public schools",
      "Guardian balances and child timeline",
      "Priority onboarding",
    ],
    highlighted: true,
  },
  {
    name: "Group",
    price: "Custom",
    unit: "per group / year",
    blurb: "For groups running several schools on one agreement.",
    features: [
      "Unlimited schools under one contract",
      "Central onboarding and data migration",
      "Named support contact and SLA",
      "Consolidated invoicing",
      "Custom retention and export terms",
      "Roadmap input",
    ],
    highlighted: false,
  },
] as const;

const comparison = [
  { module: "Admission and Learner records", packs: [true, true, true, true] },
  { module: "Fees & invoicing", packs: [true, false, true, true] },
  { module: "M-Pesa reconciliation", packs: [true, false, true, true] },
  { module: "Attendance register", packs: [false, true, true, true] },
  { module: "Timetable by academic year", packs: [false, true, true, true] },
  { module: "Parent/Guardian portal", packs: [false, false, true, true] },
  { module: "School messaging", packs: [false, false, true, true] },
  { module: "GovernmentCapitation", packs: [false, false, true, true] },
  { module: "Audit log & RBAC", packs: [true, true, true, true] },
  { module: "Named support contact", packs: [false, false, false, true] },
] as const;

const faqs = [
  {
    q: "How is a learner counted?",
    a: "A learner is counted once per term while they are active in the system. Learners marked inactive, graduated or transferred are not billed for the following term.",
  },
  {
    q: "Is there a minimum school size?",
    a: "The per-learner packs are designed for schools from 100 learners upward. Smaller schools can ask for a flat term fee instead.",
  },
  {
    q: "What is included in the price?",
    a: "Unlimited staff users, secure hosting, backups, updates and support from Nairobi. Onboarding and data import are included on the Complete and Group packs.",
  },
  {
    q: "Can we change packs mid-term?",
    a: "Yes. Upgrades take effect immediately and are prorated. Downgrades take effect at the start of the next term so no records are lost.",
  },
  {
    q: "Do parents pay to use the portal?",
    a: "No. The parent portal is part of the school's subscription. Parents never pay per login.",
  },
  {
    q: "How do we pay?",
    a: "Termly invoice by bank transfer or M-Pesa. Annual payment earns a discount. Prices shown exclude VAT.",
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(42rem 24rem at 20% -10%, rgba(16,185,129,0.15), transparent 62%)",
          }}
        />
        <Container className="relative py-16 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>Pricing</Eyebrow>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 text-balance sm:text-5xl">
              Pay per learner, per term — not for modules you never open.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              Start with the fees office, the classroom or both. Every pack includes unlimited staff
              users, secure hosting, backups and a support team that knows Kenyan schools.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/contact" className="btn btn-primary btn-lg">
                Book a free demo
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a href="#packs" className="btn btn-secondary btn-lg">
                Compare the packs
              </a>
            </div>
          </div>
        </Container>
      </section>

      <section id="packs" className="scroll-mt-24 py-16 sm:py-20">
        <Container>
          <div className="grid gap-5 lg:grid-cols-4">
            {packs.map((pack) => (
              <div
                key={pack.name}
                className={[
                  "relative flex flex-col rounded-2xl border p-6",
                  pack.highlighted
                    ? "border-emerald-700 bg-slate-900 text-white shadow-xl shadow-emerald-900/10"
                    : "border-slate-200 bg-white",
                ].join(" ")}
              >
                {pack.highlighted ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-900 uppercase">
                    Most schools
                  </span>
                ) : null}
                <p
                  className={[
                    "text-sm font-semibold",
                    pack.highlighted ? "text-emerald-300" : "text-slate-500",
                  ].join(" ")}
                >
                  {pack.name}
                </p>
                <p className="mt-3 text-3xl font-semibold tracking-tight">{pack.price}</p>
                <p
                  className={[
                    "mt-1 text-xs",
                    pack.highlighted ? "text-slate-400" : "text-slate-500",
                  ].join(" ")}
                >
                  {pack.unit}
                </p>
                <p
                  className={[
                    "mt-4 text-sm leading-relaxed",
                    pack.highlighted ? "text-slate-300" : "text-slate-600",
                  ].join(" ")}
                >
                  {pack.blurb}
                </p>

                <div
                  className={[
                    "my-5 h-px",
                    pack.highlighted ? "bg-white/10" : "bg-slate-200",
                  ].join(" ")}
                />

                <ul className="flex-1 space-y-2.5">
                  {pack.features.map((feature) => (
                    <li key={feature} className="flex gap-2.5">
                      <Check
                        className={[
                          "mt-0.5 size-4 shrink-0",
                          pack.highlighted ? "text-emerald-400" : "text-emerald-600",
                        ].join(" ")}
                        strokeWidth={3}
                        aria-hidden
                      />
                      <span
                        className={[
                          "text-sm leading-relaxed",
                          pack.highlighted ? "text-slate-300" : "text-slate-600",
                        ].join(" ")}
                      >
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link
                  href="/contact"
                  className={[
                    "btn mt-6 w-full",
                    pack.highlighted
                      ? "bg-white text-slate-900 hover:bg-slate-100"
                      : "btn-secondary",
                  ].join(" ")}
                >
                  {pack.name === "Group" ? "Talk to us" : "Start with this pack"}
                </Link>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs text-slate-500">
            Indicative pricing for this build. A formal quote follows the demo, based on your learner
            count and term dates. Prices exclude VAT.
          </p>
        </Container>
      </section>

      <section className="border-y border-slate-200 bg-slate-50 py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Compare"
            title="What is in each pack."
            description="Every pack shares the same learner records, roles and audit trail. The difference is which offices the school can run."
          />

          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border-b border-slate-200 px-4 py-3 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Module
                  </th>
                  {packs.map((pack) => (
                    <th
                      key={pack.name}
                      className="border-b border-slate-200 px-4 py-3 text-center text-xs font-semibold tracking-wide text-slate-700"
                    >
                      {pack.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.map((row) => (
                  <tr key={row.module} className="odd:bg-white">
                    <td className="border-b border-slate-100 px-4 py-3 text-slate-700">
                      {row.module}
                    </td>
                    {row.packs.map((included, index) => (
                      <td
                        key={packs[index].name}
                        className="border-b border-slate-100 px-4 py-3 text-center"
                      >
                        {included ? (
                          <Check
                            className="mx-auto size-4 text-emerald-600"
                            strokeWidth={3}
                            aria-label="Included"
                          />
                        ) : (
                          <Minus
                            className="mx-auto size-4 text-slate-300"
                            aria-label="Not included"
                          />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="card card-pad">
              <p className="text-sm font-semibold text-slate-900">Unlimited users</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Add every teacher, bursar and deputy. You pay for learners, never for seats.
              </p>
            </div>
            <div className="card card-pad">
              <p className="text-sm font-semibold text-slate-900">Hosting included</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Secure cloud hosting, nightly backups and updates are part of the subscription.
              </p>
            </div>
            <div className="card card-pad">
              <p className="text-sm font-semibold text-slate-900">Local support</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                A Nairobi team on phone and email during the school day, not a ticket queue abroad.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <Eyebrow>Billing questions</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                The answers bursars actually ask.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                If something is not here, ask us directly. We would rather explain the invoice than
                surprise you at the end of term.
              </p>
              <CheckList
                className="mt-6"
                items={[
                  "Termly or annual billing",
                  "Prorated upgrades",
                  "No charge for parent logins",
                  "Data export on request",
                ]}
              />
            </div>
            <Faq items={faqs} />
          </div>
        </Container>
      </section>

      <CtaBand
        title="Get a quote sized to your school."
        description="Tell us your learner count and which offices you want to run. We will send a clear per-term figure, with no surprise modules."
        primaryHref="/contact"
        primaryLabel="Request a quote"
        secondaryHref="/features"
        secondaryLabel="Review the features"
      />
    </>
  );
}
