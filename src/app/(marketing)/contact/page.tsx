import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { Container, CtaBand, Eyebrow, Faq } from "@/components/marketing/ui";
import { DemoForm } from "@/components/marketing/demo-form";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Talk to the team behind the school management system. Book a demo, ask about pricing or get help with onboarding. Nairobi, Kenya.",
};

const details = [
  {
    icon: Mail,
    label: "Email",
    value: "elvinobongot@gmail.com",
    href: "mailto:elvinobongot@gmail.com",
    hint: "Replies within one school day",
  },
  {
    icon: Phone,
    label: "Phone",
    value: "+254 720 297 863",
    href: "tel:+254720297863",
    hint: "Mon–Fri, 08:00–17:00 EAT",
  },
  {
    icon: MapPin,
    label: "Office",
    value: "Mwembe, Kisii",
    hint: "Visits by appointment",
  },
  {
    icon: Clock,
    label: "Support",
    value: "School-day cover",
    hint: "Phone and email during term time",
  },
];

const faqs = [
  {
    q: "How long does onboarding take?",
    a: "Most schools are running fees and attendance within a week. We import learners, guardians and classes, then train the bursar and one teacher per section. Timetables usually follow in the second week.",
  },
  {
    q: "Can we bring our existing data?",
    a: "Yes. A spreadsheet of learners, guardians, classes and outstanding balances is enough to start. We clean and import it on the Complete and Group packs.",
  },
  {
    q: "Does the demo use our real data?",
    a: "The first demo uses a prepared school so nothing sensitive is shared. If you want a second session with your own export, we can do that under a short data agreement.",
  },
  {
    q: "What do parents need to use the portal?",
    a: "A phone or laptop with a browser. They accept an email invite, choose a password, and see only their own children. No app install and no fee for parents.",
  },
  {
    q: "How secure is the data?",
    a: "Each school runs on its own subdomain and every query is scoped by the resolved school. Sessions are database-backed and hashed, roles are checked in pages and actions, and every change is audited. Backups are taken nightly.",
  },
  {
    q: "Do you support public schools and capitation?",
    a: "Yes. Public schools get a capitation module for government grant rates and tranches, kept separate from parent fees and invoice balances.",
  },
];

export default function ContactPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(42rem 24rem at 15% -10%, rgba(16,185,129,0.15), transparent 62%)",
          }}
        />
        <Container className="relative py-16 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>Contact</Eyebrow>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 text-balance sm:text-5xl">
              Talk to a team that knows schools.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              Questions about a demo, pricing, onboarding or support? Call, write or send the form.
              We answer in plain language, with a person who has sat through a real school term.
            </p>
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
              <ShieldCheck className="size-4 text-emerald-700" aria-hidden />
              Form submissions are rate limited and never added to a mailing list.
            </p>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Reach us directly
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {details.map((detail) => (
                  <div key={detail.label} className="card card-pad">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                        <detail.icon className="size-5" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          {detail.label}
                        </p>
                        {detail.href ? (
                          <a
                            href={detail.href}
                            className="mt-1 block truncate text-sm font-medium text-slate-900 hover:text-emerald-800"
                          >
                            {detail.value}
                          </a>
                        ) : (
                          <p className="mt-1 text-sm font-medium text-slate-900">
                            {detail.value}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">{detail.hint}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <p className="text-sm font-semibold text-slate-900">What happens after you send</p>
                <ol className="mt-3 space-y-3">
                  {[
                    "We read the request and check your learner count.",
                    "You get a reply with two demo times and a short agenda.",
                    "We show the modules you care about, using realistic data.",
                    "If it fits, you get a written quote and an onboarding date.",
                  ].map((step, index) => (
                    <li key={step} className="flex gap-3">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">
                        {index + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-slate-600">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <DemoForm />
          </div>
        </Container>
      </section>

      <section id="faq" className="scroll-mt-24 border-t border-slate-200 bg-slate-50 py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <Eyebrow>FAQ</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                Before you book.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Short answers to the questions that come up on almost every first call.
              </p>
            </div>
            <Faq items={faqs} />
          </div>
        </Container>
      </section>

      <CtaBand
        title="Bring your hardest admin problem."
        description="Fee reconciliation, a timetable that keeps breaking, registers that never close — show us the mess and we will walk through it on the demo."
        primaryHref="/pricing"
        primaryLabel="See pricing"
        secondaryHref="/features"
        secondaryLabel="Review the features"
      />
    </>
  );
}
