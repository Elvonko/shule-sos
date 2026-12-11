import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-emerald-700">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">
        The page or record does not exist, or it belongs to another school.
      </p>
      <Link className="btn btn-primary mt-6" href="/dashboard">Back to dashboard</Link>
    </main>
  );
}
