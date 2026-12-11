import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, Clock } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import {
  categoryHref,
  formatPostDate,
  POSTS_PER_PAGE,
  readingMinutes,
  siteOrigin,
} from "@/lib/blog";
import { listCategoryCounts, listPublishedPosts } from "@/lib/repositories/blog";
import { Container, CtaBand, Eyebrow } from "@/components/marketing/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Blog",
  description: `Practical notes on school fees, attendance, timetables and security from the ${APP_NAME} team.`,
  alternates: { canonical: `${siteOrigin()}/blog` },
};

function pageHref(page: number, category?: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/blog?${query}` : "/blog";
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const category = params.category?.trim() || undefined;

  const [{ posts, total, pageCount }, categories] = await Promise.all([
    listPublishedPosts({ page, perPage: POSTS_PER_PAGE, category }),
    listCategoryCounts(),
  ]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(44rem 24rem at 10% -10%, rgba(16,185,129,0.14), transparent 62%), radial-gradient(30rem 18rem at 95% 0%, rgba(15,118,110,0.09), transparent 60%)",
          }}
        />
        <Container className="relative py-14 sm:py-18">
          <div className="max-w-3xl">
            <Eyebrow>The {APP_NAME} journal</Eyebrow>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 text-balance sm:text-5xl">
              Practical notes on running a calmer school.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              Short, useful writing about fees, registers, timetables, parent communication and the
              security habits that keep school data where it belongs.
            </p>
          </div>
        </Container>
      </section>

      <section className="py-12 sm:py-16">
        <Container>
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Link
                href="/blog"
                className={[
                  "badge border px-3 py-1.5",
                  !category
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                ].join(" ")}
              >
                All posts
              </Link>
              {categories.map((entry) => (
                <Link
                  key={entry.category}
                  href={categoryHref(entry.category)}
                  className={[
                    "badge border px-3 py-1.5",
                    category === entry.category
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  ].join(" ")}
                >
                  {entry.category}
                  <span className="ml-1.5 text-[11px] text-slate-400">{entry.count}</span>
                </Link>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {total} {total === 1 ? "post" : "posts"}
              {category ? ` in ${category}` : ""}
            </p>
          </div>

          {posts.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-900">Nothing published here yet.</p>
              <p className="mt-1 text-sm text-slate-500">
                New writing appears as soon as the platform team publishes it.
              </p>
              {category ? (
                <Link href="/blog" className="btn btn-secondary mt-5">
                  See all posts
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-emerald-300 hover:shadow-md"
                >
                  {post.coverImageUrl ? (
                    <Link href={`/blog/${post.slug}`} className="block border-b border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.coverImageUrl}
                        alt={post.coverImageAlt || post.title}
                        loading="lazy"
                        decoding="async"
                        className="h-40 w-full object-cover"
                      />
                    </Link>
                  ) : null}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-3">
                    <Link
                      href={categoryHref(post.category)}
                      className="badge bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    >
                      {post.category}
                    </Link>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="size-3.5" aria-hidden />
                      {readingMinutes(post.body)} min read
                    </span>
                  </div>

                  <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
                    <Link
                      href={`/blog/${post.slug}`}
                      className="hover:text-emerald-800 hover:underline"
                    >
                      {post.title}
                    </Link>
                  </h2>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">
                    {post.excerpt}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <CalendarDays className="size-3.5" aria-hidden />
                      {post.publishedAt ? formatPostDate(post.publishedAt) : "Draft"}
                    </span>
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      Read
                      <ArrowRight
                        className="size-3.5 transition group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {pageCount > 1 ? (
            <nav className="mt-10 flex items-center justify-between gap-4" aria-label="Pagination">
              {page > 1 ? (
                <Link className="btn btn-secondary" href={pageHref(page - 1, category)}>
                  <ArrowLeft className="size-4" aria-hidden /> Newer
                </Link>
              ) : (
                <span />
              )}
              <p className="text-xs text-slate-500">
                Page {page} of {pageCount}
              </p>
              {page < pageCount ? (
                <Link className="btn btn-secondary" href={pageHref(page + 1, category)}>
                  Older <ArrowRight className="size-4" aria-hidden />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </Container>
      </section>

      <CtaBand
        title="Want the school on the system this term?"
        description="Book a short demo and we will walk through fees, a live register, the timetable and the parent portal with data that looks like yours."
        primaryHref="/contact"
        primaryLabel="Book a free demo"
        secondaryHref="/features"
        secondaryLabel="See the modules"
      />
    </>
  );
}
