import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { getPostById } from "@/lib/repositories/blog";
import { AccessDenied } from "@/components/access-denied";
import { BlogPostForm } from "@/components/blog-post-form";
import { DeletePostForm } from "@/components/delete-post-form";
import {
  deleteBlogPostAction,
  setBlogPublishedAction,
  updateBlogPostAction,
} from "../actions";

export const metadata: Metadata = { title: "Edit blog post" };

export default async function EditBlogPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "blog:read")) {
    return <AccessDenied permission="blog:read" />;
  }

  const { id } = await params;
  const post = await getPostById(id);
  if (!post) notFound();

  const { saved, error } = await searchParams;
  const canWrite = can(session.role, "blog:write");
  const published = post.status === "PUBLISHED";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/admin/blog"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to blog CMS
      </Link>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          That change did not save. Try again.
        </div>
      ) : null}

      {saved ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {saved === "created"
            ? "Post created."
            : saved === "published"
              ? "Post published."
              : saved === "unpublished"
                ? "Post moved back to draft."
                : "Changes saved."}
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{post.title}</h1>
          <p className="mt-1 font-mono text-xs text-slate-500">/blog/{post.slug}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={["badge", statusStyle(post.status)].join(" ")}>
            {titleCase(post.status)}
          </span>
          {published ? (
            <Link
              className="btn btn-secondary"
              href={`/blog/${post.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="size-4" aria-hidden /> View
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.9fr_1fr] lg:items-start">
        <div className="card card-pad">
          {canWrite ? (
            <BlogPostForm
              action={updateBlogPostAction}
              mode="edit"
              initial={{
                id: post.id,
                title: post.title,
                slug: post.slug,
                category: post.category,
                excerpt: post.excerpt,
                body: post.body,
                status: post.status,
                coverImageUrl: post.coverImageUrl,
                coverImageAlt: post.coverImageAlt,
              }}
            />
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                You can read this post but not edit it. The excerpt and body are shown below.
              </p>
              <div>
                <h2 className="text-sm font-semibold">Excerpt</h2>
                <p className="mt-1 text-sm text-slate-700">{post.excerpt}</p>
              </div>
              <div>
                <h2 className="text-sm font-semibold">Body</h2>
                <div className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                  {post.body}
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <section className="card card-pad">
            <h2 className="text-sm font-semibold">Publishing</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-medium">{titleCase(post.status)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Published</dt>
                <dd className="text-right font-medium">
                  {post.publishedAt ? formatDateTime(post.publishedAt, tenant.timezone) : "Not yet"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-right font-medium">{post.category}</dd>
              </div>
            </dl>

            {canWrite ? (
              <form action={setBlogPublishedAction} className="mt-4">
                <input type="hidden" name="postId" value={post.id} />
                <input type="hidden" name="publish" value={published ? "0" : "1"} />
                <button className="btn btn-secondary w-full" type="submit">
                  {published ? "Move back to draft" : "Publish now"}
                </button>
              </form>
            ) : null}
          </section>

          <section className="card card-pad">
            <h2 className="text-sm font-semibold">Details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Author</dt>
                <dd className="text-right font-medium">
                  {post.author
                    ? `${post.author.firstName} ${post.author.lastName}`
                    : "Platform team"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-right font-medium">
                  {formatDateTime(post.createdAt, tenant.timezone)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Updated</dt>
                <dd className="text-right font-medium">
                  {formatDateTime(post.updatedAt, tenant.timezone)}
                </dd>
              </div>
            </dl>
          </section>

          {canWrite ? (
            <section className="card card-pad">
              <h2 className="text-sm font-semibold text-red-700">Danger zone</h2>
              <p className="mt-1 text-xs text-slate-500">
                Deleting removes the post from the CMS and the public blog. This cannot be undone.
              </p>
              <div className="mt-3">
                <DeletePostForm
                  action={deleteBlogPostAction}
                  postId={post.id}
                  title={post.title}
                />
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
