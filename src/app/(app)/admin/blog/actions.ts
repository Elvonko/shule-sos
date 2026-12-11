"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { blogPostSchema } from "@/lib/validators";
import {
  isBlogImageMime,
  blogImageUrl,
  MAX_BLOG_IMAGE_BYTES,
  sniffImageMime,
} from "@/lib/blog-images";
import {
  createPost,
  deletePost,
  getPostById,
  setPostPublished,
  storeBlogImage,
  updatePost,
} from "@/lib/repositories/blog";
import type { FormState } from "@/lib/forms";

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function throttled(userId: string): boolean {
  return !rateLimit(
    `cms:${userId}`,
    RATE_LIMITS.writePerUser.limit,
    RATE_LIMITS.writePerUser.windowMs,
  ).ok;
}

async function auditPost(input: {
  tenantId: string;
  actorUserId: string;
  action: string;
  postId: string;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  await audit({
    ...input,
    entityType: "BlogPost",
    entityId: input.postId,
    metadata: { scope: "platform", ...input.metadata },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });
}

function revalidatePost(slug?: string) {
  revalidatePath("/blog");
  revalidatePath("/admin/blog");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/blog/${slug}`);
}

type ImageUploadResult = { ok: true; url: string } | { ok: false; error: string };

export async function uploadBlogImageAction(formData: FormData): Promise<ImageUploadResult> {
  const context = await requireSession();
  if (!can(context.session.role, "blog:write")) {
    return { ok: false, error: "You do not have permission to add images." };
  }

  if (!rateLimit(`blog-image:${context.session.user.id}`, 30, 60_000).ok) {
    return { ok: false, error: "Too many uploads. Wait a minute and try again." };
  }

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Choose an image file first." };
  }
  if (file.size > MAX_BLOG_IMAGE_BYTES) {
    return { ok: false, error: "Images must be 3 MB or smaller." };
  }

  const declared = file.type.toLowerCase();
  if (!isBlogImageMime(declared)) {
    return { ok: false, error: "Use a JPEG, PNG, WebP or GIF image. SVG is not accepted." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageMime(bytes);
  if (!sniffed || sniffed !== declared) {
    return { ok: false, error: "That file does not look like the image type it claims to be." };
  }

  const image = await storeBlogImage({
    mimeType: sniffed,
    data: bytes,
    uploadedByUserId: context.session.user.id,
  });

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "blog.image_uploaded",
    entityType: "BlogImage",
    entityId: image.id,
    summary: `Uploaded blog image (${sniffed}, ${Math.round(file.size / 1024)} KB)`,
    metadata: { scope: "platform", mimeType: sniffed, sizeBytes: file.size },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  return { ok: true, url: blogImageUrl(image.id) };
}

export async function createBlogPostAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "blog:write")) {
    return { error: "You do not have permission to publish posts." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = blogPostSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  let post: { id: string; slug: string };
  try {
    post = await createPost(parsed.data, context.session.user.id);
  } catch (error) {
    console.error("[blog] create failed", error);
    return { error: "Could not save the post. Try again." };
  }

  await auditPost({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "blog.post_created",
    postId: post.id,
    summary: `Created blog post "${parsed.data.title}" (${parsed.data.status.toLowerCase()})`,
    metadata: { slug: post.slug, category: parsed.data.category, status: parsed.data.status },
  });

  revalidatePost(post.slug);
  redirect(`/admin/blog/${post.id}?saved=created`);
}

export async function updateBlogPostAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "blog:write")) {
    return { error: "You do not have permission to edit posts." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const postId = String(formData.get("postId") ?? "").trim();
  if (!postId) return { error: "Post is missing." };

  const parsed = blogPostSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const before = await getPostById(postId);
  if (!before) return { error: "Post not found." };

  let post: { id: string; slug: string };
  try {
    post = await updatePost(postId, parsed.data);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: error.message };
    }
    console.error("[blog] update failed", error);
    return { error: "Could not save the post. Try again." };
  }

  await auditPost({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "blog.post_updated",
    postId,
    summary: `Updated blog post "${parsed.data.title}" (${parsed.data.status.toLowerCase()})`,
    metadata: {
      slug: post.slug,
      previousSlug: before.slug,
      category: parsed.data.category,
      status: parsed.data.status,
    },
  });

  revalidatePost(before.slug);
  if (post.slug !== before.slug) revalidatePost(post.slug);
  redirect(`/admin/blog/${postId}?saved=1`);
}

export async function setBlogPublishedAction(formData: FormData): Promise<void> {
  const context = await requireSession();
  if (!can(context.session.role, "blog:write")) {
    redirect("/admin/blog");
  }

  const postId = String(formData.get("postId") ?? "").trim();
  const publish = String(formData.get("publish") ?? "") === "1";
  if (!postId) redirect("/admin/blog");

  let post: { title: string; slug: string };
  try {
    post = await setPostPublished(postId, publish);
  } catch (error) {
    console.error("[blog] publish toggle failed", error);
    redirect(`/admin/blog/${postId}?error=1`);
  }

  await auditPost({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: publish ? "blog.post_published" : "blog.post_unpublished",
    postId,
    summary: `${publish ? "Published" : "Unpublished"} blog post "${post.title}"`,
    metadata: { slug: post.slug },
  });

  revalidatePost(post.slug);
  redirect(`/admin/blog/${postId}?saved=${publish ? "published" : "unpublished"}`);
}

export async function deleteBlogPostAction(formData: FormData): Promise<void> {
  const context = await requireSession();
  if (!can(context.session.role, "blog:write")) {
    redirect("/admin/blog");
  }

  const postId = String(formData.get("postId") ?? "").trim();
  if (!postId) redirect("/admin/blog");

  let post: { title: string; slug: string };
  try {
    post = await deletePost(postId);
  } catch (error) {
    console.error("[blog] delete failed", error);
    redirect(`/admin/blog/${postId}?error=1`);
  }

  await auditPost({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "blog.post_deleted",
    postId,
    summary: `Deleted blog post "${post.title}"`,
    metadata: { slug: post.slug },
  });

  revalidatePost(post.slug);
  redirect("/admin/blog?deleted=1");
}
