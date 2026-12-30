/**
 * Blog end-to-end: draft stays private, publishing exposes the post, the body is
 * escaped rather than executed, the sitemap follows publication, and the CMS is
 * behind a session.
 *
 * Run with the dev server up: npm run verify:blog
 */
import { PrismaClient } from "@prisma/client";

try {
  process.loadEnvFile();
} catch {
  // DATABASE_URL may already be exported.
}

const base = process.env.SMOKE_URL || "http://localhost:3000";
const prisma = new PrismaClient();
let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`PASS  ${name}`);
  else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function get(path: string) {
  const response = await fetch(`${base}${path}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    headers: response.headers,
    body: await response.text(),
  };
}

async function main() {
  const stamp = Date.now();
  const slug = `verify-blog-${stamp}`;
  const title = `Verify blog post ${stamp}`;
  const excerpt =
    "A temporary post created by verify-blog to prove drafts stay private and published posts reach the public site.";
  const xss = '<script>alert("xss")</script>';
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );

  const author = await prisma.user.findUnique({
    where: { email: "super@macrobay.app" },
    select: { id: true },
  });

  const image = await prisma.blogImage.create({
    data: {
      mimeType: "image/png",
      sizeBytes: png.length,
      data: png,
      uploadedByUserId: author?.id ?? null,
    },
  });
  const imageUrl = `/api/blog/images/${image.id}`;

  const body = [
    "## A temporary post",
    "",
    "This body checks that the public renderer treats text as text. It includes **bold** text and an attempted script tag:",
    "",
    xss,
    "",
    `![A tiny pixel](${imageUrl})`,
    "",
    "![Not allowed](javascript:alert(1))",
    "",
    "- one item",
    "- another item",
    "",
    "> A quote for the renderer.",
  ].join("\n");

  const post = await prisma.blogPost.create({
    data: {
      slug,
      title,
      excerpt,
      body,
      coverImageUrl: imageUrl,
      coverImageAlt: "Verify cover image",
      category: "Product",
      status: "DRAFT",
      publishedAt: null,
      authorUserId: author?.id ?? null,
    },
  });

  try {
    console.log("Public blog index\n");

    const index = await get("/blog");
    check("/blog returns 200", index.status === 200, `status ${index.status}`);
    check("/blog is indexable", index.body.includes('content="index, follow"'));
    check(
      "/blog does not list the draft",
      !index.body.includes(title),
      "a draft appeared on the public index",
    );

    console.log("\nUploaded images\n");

    const served = await fetch(`${base}${imageUrl}`, { signal: AbortSignal.timeout(60_000) });
    const servedBytes = new Uint8Array(await served.arrayBuffer());
    check("an uploaded image is served", served.status === 200, `status ${served.status}`);
    check(
      "an uploaded image has a raster content type",
      served.headers.get("content-type") === "image/png",
      served.headers.get("content-type") ?? "no content type",
    );
    check(
      "an uploaded image is served with nosniff",
      served.headers.get("x-content-type-options") === "nosniff",
    );
    check(
      "an uploaded image is cached immutably",
      (served.headers.get("cache-control") ?? "").includes("immutable"),
    );
    check("an uploaded image returns its exact bytes", servedBytes.length === png.length);

    const missingImage = await get("/api/blog/images/aaaaaaaaaaaaaaaaaaaaaaaa");
    check("an unknown image id returns 404", missingImage.status === 404);
    const badImage = await get("/api/blog/images/not-an-image");
    check("a malformed image id returns 404", badImage.status === 404);

    console.log("\nDraft privacy\n");

    const draft = await get(`/blog/${slug}`);
    check("a draft URL returns 404", draft.status === 404, `status ${draft.status}`);

    const draftSitemap = await get("/sitemap.xml");
    check(
      "a draft is not in the sitemap",
      !draftSitemap.body.includes(`/blog/${slug}`),
      "draft leaked into the sitemap",
    );

    console.log("\nPublishing\n");

    await prisma.blogPost.update({
      where: { id: post.id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });

    const published = await get(`/blog/${slug}`);
    check("a published post returns 200", published.status === 200, `status ${published.status}`);
    check("the post renders its title", published.body.includes(title));
    check(
      "the post renders its heading",
      published.body.includes("A temporary post"),
      "markdown heading was not rendered",
    );
    check(
      "the post renders bold text",
      published.body.includes("<strong>bold</strong>"),
      "inline bold was not rendered",
    );
    check(
      "the body is escaped, not executed",
      !published.body.includes(xss) && published.body.includes("&lt;script&gt;"),
      "raw body HTML reached the page",
    );
    check(
      "the post has a canonical URL",
      published.body.includes(`rel="canonical"`) && published.body.includes(`/blog/${slug}`),
      "canonical URL is missing",
    );
    check(
      "the post publishes OpenGraph metadata",
      published.body.includes('property="og:type"') && published.body.includes('content="article"'),
      "article OpenGraph metadata is missing",
    );
    check(
      "the post renders its cover image",
      published.body.includes(`src="${imageUrl}"`) &&
        published.body.includes('alt="Verify cover image"'),
      "cover image is missing",
    );
    check(
      "the post renders an inline image",
      published.body.includes('alt="A tiny pixel"'),
      "inline image is missing",
    );
    check(
      "an unsafe image URL is not rendered",
      !published.body.includes('src="javascript:') &&
        published.body.includes("[image omitted]"),
      "a javascript image URL became an image source",
    );
    check(
      "the cover appears in social metadata",
      published.body.includes('property="og:image"') && published.body.includes(imageUrl),
      "OpenGraph image is missing",
    );

    const publishedIndex = await get("/blog");
    check(
      "the public index lists the published post",
      publishedIndex.body.includes(title),
      "new post is missing from the index",
    );
    check(
      "the index shows the cover thumbnail",
      publishedIndex.body.includes(`src="${imageUrl}"`),
      "cover thumbnail is missing from the index",
    );

    const publishedSitemap = await get("/sitemap.xml");
    check(
      "a published post is in the sitemap",
      publishedSitemap.body.includes(`/blog/${slug}`),
      "published post is missing from the sitemap",
    );

    console.log("\nCMS access\n");

    const cms = await get("/admin/blog");
    check(
      "the CMS redirects anonymous visitors to login",
      cms.status === 307 && cms.location === "/login",
      `status ${cms.status} -> ${cms.location}`,
    );

    const newCms = await get("/admin/blog/new");
    check(
      "the new-post form requires a session",
      newCms.status === 307 && newCms.location === "/login",
      `status ${newCms.status} -> ${newCms.location}`,
    );

    console.log("\nUnpublishing\n");

    await prisma.blogPost.update({
      where: { id: post.id },
      data: { status: "DRAFT", publishedAt: null },
    });

    const unpublished = await get(`/blog/${slug}`);
    check(
      "an unpublished post returns 404",
      unpublished.status === 404,
      `status ${unpublished.status}`,
    );

    const unpublishedSitemap = await get("/sitemap.xml");
    check(
      "an unpublished post leaves the sitemap",
      !unpublishedSitemap.body.includes(`/blog/${slug}`),
      "unpublished post is still in the sitemap",
    );
  } finally {
    await prisma.blogPost.deleteMany({ where: { id: post.id } });
    await prisma.blogImage.deleteMany({ where: { id: image.id } });
    await prisma.$disconnect();
  }

  console.log("");
  if (failures > 0) {
    console.error(`${failures} blog check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All blog checks passed.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
