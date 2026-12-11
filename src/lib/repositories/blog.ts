import { prisma } from "@/lib/db";
import { BLOG_CATEGORIES, POSTS_PER_PAGE, slugify } from "@/lib/blog";
import type { BlogPostInput } from "@/lib/validators";

const PUBLISHED = "PUBLISHED";
const DRAFT = "DRAFT";

type PostStatus = typeof PUBLISHED | typeof DRAFT;

export type PublicPost = Awaited<ReturnType<typeof listPublishedPosts>>["posts"][number];

async function uniqueSlug(base: string, ignoreId?: string): Promise<string> {
  const root = slugify(base) || "post";
  let candidate = root;
  let suffix = 2;

  for (;;) {
    const clash = await prisma.blogPost.findFirst({
      where: {
        slug: candidate,
        ...(ignoreId ? { NOT: { id: ignoreId } } : {}),
      },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}

export async function listPublishedPosts(input: {
  page?: number;
  perPage?: number;
  category?: string;
}) {
  const perPage = Math.max(1, Math.min(24, input.perPage ?? POSTS_PER_PAGE));
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const where = {
    status: PUBLISHED,
    publishedAt: { not: null },
    ...(input.category ? { category: input.category } : {}),
  };

  const [posts, total] = await Promise.all([
    prisma.blogPost.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        author: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.blogPost.count({ where }),
  ]);

  return {
    posts,
    total,
    page,
    perPage,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
  };
}

export async function getPublishedPostBySlug(slug: string) {
  return prisma.blogPost.findFirst({
    where: { slug, status: PUBLISHED, publishedAt: { not: null } },
    include: {
      author: { select: { firstName: true, lastName: true } },
    },
  });
}

export async function listRelatedPosts(input: {
  category: string;
  excludeId: string;
  take?: number;
}) {
  const take = input.take ?? 3;
  const sameCategory = await prisma.blogPost.findMany({
    where: {
      status: PUBLISHED,
      publishedAt: { not: null },
      category: input.category,
      id: { not: input.excludeId },
    },
    orderBy: { publishedAt: "desc" },
    take,
  });

  if (sameCategory.length >= take) return sameCategory;

  const fill = await prisma.blogPost.findMany({
    where: {
      status: PUBLISHED,
      publishedAt: { not: null },
      id: { notIn: [input.excludeId, ...sameCategory.map((post) => post.id)] },
    },
    orderBy: { publishedAt: "desc" },
    take: take - sameCategory.length,
  });

  return [...sameCategory, ...fill];
}

export async function listCategoryCounts() {
  const rows = await prisma.blogPost.findMany({
    where: { status: PUBLISHED, publishedAt: { not: null } },
    select: { category: true },
  });

  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  }

  return BLOG_CATEGORIES.filter((category) => counts.has(category)).map((category) => ({
    category,
    count: counts.get(category) ?? 0,
  }));
}

export async function listAdminPosts(input: { status?: PostStatus; query?: string }) {
  const query = input.query?.trim();
  const where = {
    ...(input.status ? { status: input.status } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query } },
            { slug: { contains: query } },
            { category: { contains: query } },
          ],
        }
      : {}),
  };

  const [posts, total, published, drafts] = await Promise.all([
    prisma.blogPost.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        author: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.blogPost.count(),
    prisma.blogPost.count({ where: { status: PUBLISHED } }),
    prisma.blogPost.count({ where: { status: DRAFT } }),
  ]);

  return { posts, stats: { total, published, drafts } };
}

export async function getPostById(id: string) {
  return prisma.blogPost.findUnique({
    where: { id },
    include: {
      author: { select: { firstName: true, lastName: true } },
    },
  });
}

export async function createPost(input: BlogPostInput, authorUserId: string) {
  const slug = await uniqueSlug(input.slug || input.title);

  return prisma.blogPost.create({
    data: {
      slug,
      title: input.title,
      excerpt: input.excerpt,
      body: input.body,
      coverImageUrl: input.coverImageUrl ?? null,
      coverImageAlt: input.coverImageAlt ?? null,
      category: input.category,
      status: input.status,
      publishedAt: input.status === PUBLISHED ? new Date() : null,
      authorUserId,
    },
    select: { id: true, slug: true, status: true },
  });
}

export async function updatePost(id: string, input: BlogPostInput) {
  const existing = await prisma.blogPost.findUnique({
    where: { id },
    select: { id: true, publishedAt: true },
  });
  if (!existing) throw new Error("Post not found.");

  const slug = await uniqueSlug(input.slug || input.title, id);
  const publish = input.status === PUBLISHED;

  return prisma.blogPost.update({
    where: { id },
    data: {
      slug,
      title: input.title,
      excerpt: input.excerpt,
      body: input.body,
      coverImageUrl: input.coverImageUrl ?? null,
      coverImageAlt: input.coverImageAlt ?? null,
      category: input.category,
      status: input.status,
      publishedAt: publish ? (existing.publishedAt ?? new Date()) : null,
    },
    select: { id: true, slug: true, status: true },
  });
}

export async function setPostPublished(id: string, publish: boolean) {
  const existing = await prisma.blogPost.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true, publishedAt: true },
  });
  if (!existing) throw new Error("Post not found.");

  await prisma.blogPost.update({
    where: { id },
    data: {
      status: publish ? PUBLISHED : DRAFT,
      publishedAt: publish ? (existing.publishedAt ?? new Date()) : null,
    },
  });

  return existing;
}

export async function deletePost(id: string) {
  const existing = await prisma.blogPost.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true },
  });
  if (!existing) throw new Error("Post not found.");

  await prisma.blogPost.delete({ where: { id } });
  return existing;
}

export async function storeBlogImage(input: {
  mimeType: string;
  data: Uint8Array<ArrayBuffer>;
  uploadedByUserId: string;
}) {
  return prisma.blogImage.create({
    data: {
      mimeType: input.mimeType,
      sizeBytes: input.data.byteLength,
      data: input.data,
      uploadedByUserId: input.uploadedByUserId,
    },
    select: { id: true },
  });
}

export async function getBlogImage(id: string) {
  return prisma.blogImage.findUnique({
    where: { id },
    select: { data: true, mimeType: true, sizeBytes: true },
  });
}
