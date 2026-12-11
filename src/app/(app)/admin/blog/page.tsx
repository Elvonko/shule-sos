import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { listAdminPosts } from "@/lib/repositories/blog";
import { AccessDenied } from "@/components/access-denied";
import { setBlogPublishedAction } from "./actions";

export const metadata: Metadata = { title: "Blog CMS" };

const FILTERS = ["PUBLISHED", "DRAFT"] as const;
type Filter = (typeof FILTERS)[number];

function isFilter(value: string | undefined): value is Filter {
  return !!value && (FILTERS as readonly string[]).includes(value);
}

function filterHref(status?: string, query?: string) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/admin/blog?${search}` : "/admin/blog";
}

export default async function AdminBlogPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; saved?: string; deleted?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "blog:read")) {
    return <AccessDenied permission="blog:read" />;
  }

  const params = await searchParams;
  const status = isFilter(params.status) ? params.status : undefined;
  const query = (params.q ?? "").trim();
  const { posts, stats } = await listAdminPosts({ status, query });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Blog CMS</h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform-wide posts for the public marketing site. Drafts stay private until you publish
            them.
          </p>
        </div>
        <Link className="btn btn-primary" href="/admin/blog/new">
          <Plus className="size-4" aria-hidden /> New post
        </Link>
      </div>

      {params.saved || params.deleted ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {params.deleted ? "Post deleted." : "Changes saved."}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/admin/blog"
          className="card card-pad transition hover:border-emerald-300 hover:shadow-sm"
        >
          <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <BookOpen className="size-4" aria-hidden /> All posts
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{stats.total}</p>
        </Link>
        <Link
          href="/admin/blog?status=PUBLISHED"
          className="card card-pad transition hover:border-emerald-300 hover:shadow-sm"
        >
          <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CheckCircle2 className="size-4 text-emerald-600" aria-hidden /> Published
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{stats.published}</p>
        </Link>
        <Link
          href="/admin/blog?status=DRAFT"
          className="card card-pad transition hover:border-emerald-300 hover:shadow-sm"
        >
          <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <FileText className="size-4 text-amber-600" aria-hidden /> Drafts
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{stats.drafts}</p>
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Link
            href={filterHref(undefined, query)}
            className={[
              "badge border px-3 py-1.5",
              !status
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            ].join(" ")}
          >
            All
          </Link>
          {FILTERS.map((filter) => (
            <Link
              key={filter}
              href={filterHref(filter, query)}
              className={[
                "badge border px-3 py-1.5",
                status === filter
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              ].join(" ")}
            >
              {titleCase(filter)}
            </Link>
          ))}
        </div>

        <form className="flex gap-2" action="/admin/blog">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <label className="sr-only" htmlFor="q">
            Search posts
          </label>
          <input
            className="input sm:w-64"
            id="q"
            name="q"
            defaultValue={query}
            placeholder="Search title, slug or category"
          />
          <button className="btn btn-secondary" type="submit">
            <Search className="size-4" aria-hidden /> Search
          </button>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Post</th>
                <th className="th">Category</th>
                <th className="th">Status</th>
                <th className="th">Author</th>
                <th className="th">Updated</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {posts.length === 0 ? (
                <tr>
                  <td className="px-4 py-14 text-center text-sm text-slate-500" colSpan={6}>
                    <BookOpen className="mx-auto mb-2 size-6 text-slate-300" aria-hidden />
                    {query || status
                      ? "No posts match this view."
                      : "No posts yet. Write the first one."}
                  </td>
                </tr>
              ) : (
                posts.map((post) => (
                  <tr key={post.id} className="hover:bg-slate-50">
                    <td className="td">
                      <div className="flex items-center gap-3">
                        {post.coverImageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={post.coverImageUrl}
                            alt=""
                            loading="lazy"
                            className="size-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <Link
                            className="font-medium text-slate-900 hover:text-emerald-800 hover:underline"
                            href={`/admin/blog/${post.id}`}
                          >
                            {post.title}
                          </Link>
                          <p className="mt-0.5 line-clamp-1 font-mono text-[11px] text-slate-500">
                            /blog/{post.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="td text-sm">{post.category}</td>
                    <td className="td">
                      <span className={["badge", statusStyle(post.status)].join(" ")}>
                        {titleCase(post.status)}
                      </span>
                    </td>
                    <td className="td text-sm text-slate-600">
                      {post.author
                        ? `${post.author.firstName} ${post.author.lastName}`
                        : "Platform team"}
                    </td>
                    <td className="td text-sm text-slate-500">
                      {formatDateTime(post.updatedAt, tenant.timezone)}
                    </td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-2">
                        {post.status === "PUBLISHED" ? (
                          <Link
                            className="btn btn-secondary px-2.5 py-1.5"
                            href={`/blog/${post.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`View ${post.title}`}
                          >
                            <Eye className="size-4" aria-hidden />
                          </Link>
                        ) : null}
                        <Link
                          className="btn btn-secondary px-2.5 py-1.5"
                          href={`/admin/blog/${post.id}`}
                          aria-label={`Edit ${post.title}`}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Link>
                        <form action={setBlogPublishedAction}>
                          <input type="hidden" name="postId" value={post.id} />
                          <input
                            type="hidden"
                            name="publish"
                            value={post.status === "PUBLISHED" ? "0" : "1"}
                          />
                          <button className="btn btn-secondary px-2.5 py-1.5 text-xs" type="submit">
                            {post.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Public blog:{" "}
        <Link className="font-medium text-emerald-700 hover:underline" href="/blog" target="_blank">
          /blog
        </Link>
        . Posts are platform-level, not tied to {tenant.name}.
      </p>
    </div>
  );
}
