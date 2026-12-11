import { getBlogImage } from "@/lib/repositories/blog";

/**
 * Public read-only image endpoint for the journal. Uploads are immutable, so the
 * response can be cached for a year. The id is an unguessable cuid and the
 * content type is the one we sniffed at upload time — never the client's claim.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-z0-9]{20,32}$/i.test(id)) {
    return new Response("Not found", { status: 404 });
  }

  const image = await getBlogImage(id);
  if (!image) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Length": String(image.sizeBytes),
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
