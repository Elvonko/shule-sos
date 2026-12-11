import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown } from "lucide-react";

export function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={["mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8", className].join(" ")}>
      {children}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold tracking-[0.18em] text-emerald-700 uppercase">
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  invert = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  invert?: boolean;
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow ? (
        <p
          className={[
            "text-xs font-semibold tracking-[0.18em] uppercase",
            invert ? "text-emerald-300" : "text-emerald-700",
          ].join(" ")}
        >
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={[
          "mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl",
          invert ? "text-white" : "text-slate-900",
        ].join(" ")}
      >
        {title}
      </h2>
      {description ? (
        <p
          className={[
            "mt-4 text-base leading-relaxed text-pretty",
            invert ? "text-slate-300" : "text-slate-600",
          ].join(" ")}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function CheckItem({
  children,
  invert = false,
}: {
  children: ReactNode;
  invert?: boolean;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={[
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
          invert ? "bg-emerald-400/15 text-emerald-300" : "bg-emerald-50 text-emerald-700",
        ].join(" ")}
      >
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </span>
      <span
        className={[
          "text-sm leading-relaxed",
          invert ? "text-slate-300" : "text-slate-600",
        ].join(" ")}
      >
        {children}
      </span>
    </li>
  );
}

export function CheckList({
  items,
  invert = false,
  className = "",
}: {
  items: ReactNode[];
  invert?: boolean;
  className?: string;
}) {
  return (
    <ul className={["space-y-3", className].join(" ")}>
      {items.map((item, index) => (
        <CheckItem key={index} invert={invert}>
          {item}
        </CheckItem>
      ))}
    </ul>
  );
}

export function Faq({ items }: { items: Array<{ q: string; a: string }> }) {
  return (
    <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {items.map((item) => (
        <details key={item.q} className="group px-5 py-4 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
            {item.q}
            <ChevronDown
              className="size-4 shrink-0 text-slate-400 transition group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

export function CtaBand({
  title,
  description,
  primaryHref = "/contact",
  primaryLabel = "Book a free demo",
  secondaryHref = "/pricing",
  secondaryLabel = "See pricing",
}: {
  title: string;
  description: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <section className="relative overflow-hidden bg-slate-900">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(40rem 20rem at 15% 0%, rgba(16,185,129,0.28), transparent 60%), radial-gradient(32rem 18rem at 90% 100%, rgba(5,150,105,0.22), transparent 60%)",
        }}
      />
      <Container className="relative py-16 sm:py-20">
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-white text-balance sm:text-4xl">
              {title}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">{description}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={primaryHref} className="btn btn-primary btn-lg">
              {primaryLabel}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href={secondaryHref}
              className="btn btn-lg border border-white/20 bg-white/5 text-white hover:bg-white/10"
            >
              {secondaryLabel}
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}

export function MockWindow({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-rose-300" />
          <span className="size-2.5 rounded-full bg-amber-300" />
          <span className="size-2.5 rounded-full bg-emerald-300" />
          <p className="ml-2 text-xs font-medium text-slate-600">{title}</p>
        </div>
        {badge ? (
          <span className="badge bg-emerald-100 text-emerald-800">{badge}</span>
        ) : null}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

export function Stat({
  value,
  label,
  detail,
}: {
  value: string;
  label: string;
  detail?: string;
}) {
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      {detail ? <p className="mt-1 text-xs text-slate-500">{detail}</p> : null}
    </div>
  );
}
