import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, CalendarDays, Clock, UserRound } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import {
  formatPostDate,
  readingMinutes,
  siteOrigin,
} from "@/lib/blog";
import { isSafeImageUrl } from "@/lib/blog-images";
import {
  getPublishedPostBySlug,
  listRelatedPosts,
} from "@/lib/repositories/blog";
import { Container, CtaBand, Eyebrow } from "@/components/marketing/ui";
import { PostBody } from "@/components/blog/post-body";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

const loadPost = cache(getPublishedPostBySlug);

function authorName(post: { author: { firstName: string; lastName: string } | null }) {
  return post.author ? `${post.author.firstName} ${post.author.lastName}` : "The platform team";
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) return { title: "Post not found", robots: { index: false, follow: false } };

  const url = `${siteOrigin()}/blog/${post.slug}`;
  const cover =
    post.coverImageUrl && isSafeImageUrl(post.coverImageUrl)
      ? `${siteOrigin()}${post.coverImageUrl}`
      : undefined;
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      url,
      siteName: APP_NAME,
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [authorName(post)],
      images: cover ? [{ url: cover, alt: post.coverImageAlt || post.title }] : undefined,
    },
    twitter: {
      card: cover ? "summary_large_image" : "summary",
      title: post.title,
      description: post.excerpt,
      images: cover ? [cover] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) notFound();

  const related = await listRelatedPosts({
    category: post.category,
    excludeId: post.id,
    take: 3,
  });

  return (
    <>
      <section className="border-b border-slate-200 bg-slate-50">
        <Container className="py-10 sm:py-14">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="size-4" aria-hidden /> All posts
          </Link>

          <div className="mt-7 max-w-3xl">
            <Link
              href={`/blog?category=${encodeURIComponent(post.category)}`}
              className="badge bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
            >
              {post.category}
            </Link>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 text-balance sm:text-4xl lg:text-5xl">
              {post.title}
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">{post.excerpt}</p>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="size-3.5" aria-hidden />
                {authorName(post)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" aria-hidden />
                {post.publishedAt ? formatPostDate(post.publishedAt) : "Unpublished"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden />
                {readingMinutes(post.body)} min read
              </span>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-10 sm:py-14">
        <Container>
          <article className="mx-auto max-w-3xl">
            {post.coverImageUrl && isSafeImageUrl(post.coverImageUrl) ? (
              <figure className="mb-10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={post.coverImageUrl}
                  alt={post.coverImageAlt || post.title}
                  decoding="async"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50"
                />
                {post.coverImageAlt ? (
                  <figcaption className="mt-2 text-center text-xs text-slate-500">
                    {post.coverImageAlt}
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
            <PostBody body={post.body} />
          </article>
        </Container>
      </section>

      {related.length > 0 ? (
        <section className="border-t border-slate-200 bg-slate-50 py-12 sm:py-16">
          <Container>
            <Eyebrow>Keep reading</Eyebrow>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
              More from the journal
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.id}
                  href={`/blog/${item.slug}`}
                  className="card card-pad transition hover:border-emerald-300 hover:shadow-md"
                >
                  <span className="badge bg-emerald-50 text-emerald-800">{item.category}</span>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {item.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <CtaBand
        title="See the system behind the writing."
        description="A short demo covers fees, M-Pesa reconciliation, attendance, the timetable and the parent portal — using a school like yours."
        primaryHref="/contact"
        primaryLabel="Book a free demo"
        secondaryHref="/features"
        secondaryLabel="Explore features"
      />
    </>
  );
}
