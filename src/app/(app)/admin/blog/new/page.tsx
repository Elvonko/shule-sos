import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { AccessDenied } from "@/components/access-denied";
import { BlogPostForm } from "@/components/blog-post-form";
import { createBlogPostAction } from "../actions";

export const metadata: Metadata = { title: "New blog post" };

export default async function NewBlogPostPage() {
  const { session } = await requireSession();
  if (!can(session.role, "blog:write")) {
    return <AccessDenied permission="blog:write" />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/admin/blog"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to blog CMS
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New blog post</h1>
        <p className="mt-1 text-sm text-slate-600">
          Write for the public marketing site. Save a draft first if you are not ready to publish.
        </p>
      </div>

      <div className="card card-pad">
        <BlogPostForm action={createBlogPostAction} mode="create" />
      </div>
    </div>
  );
}
