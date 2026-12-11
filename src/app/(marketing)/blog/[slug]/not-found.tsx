import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { Container } from "@/components/marketing/ui";

export default function BlogPostNotFound() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-lg text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
            <FileQuestion className="size-6" aria-hidden />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">That post is not here.</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            It may have been unpublished or the link may be wrong. The rest of the journal is still
            open.
          </p>
          <Link className="btn btn-primary mt-6" href="/blog">
            <ArrowLeft className="size-4" aria-hidden /> Back to the blog
          </Link>
        </div>
      </Container>
    </section>
  );
}
