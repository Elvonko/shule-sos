"use client";

import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] render error", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-slate-600">
        The request could not be completed. If this keeps happening, contact your school administrator.
      </p>
      <button className="btn btn-primary mt-6" onClick={reset} type="button">
        Try again
      </button>
    </div>
  );
}
