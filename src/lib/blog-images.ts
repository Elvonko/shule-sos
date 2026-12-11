/**
 * Blog artwork rules, shared by the CMS, the validators and the public renderer.
 *
 * Images are uploaded to this app and served from this origin. Remote URLs are
 * refused on purpose: the CSP only allows `img-src 'self'`, and it keeps the
 * journal free of third-party tracking pixels.
 */

export const MAX_BLOG_IMAGE_BYTES = 3 * 1024 * 1024;

export const BLOG_IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;

export type BlogImageMime = keyof typeof BLOG_IMAGE_TYPES;

export function isBlogImageMime(value: string): value is BlogImageMime {
  return Object.prototype.hasOwnProperty.call(BLOG_IMAGE_TYPES, value);
}

/**
 * Confirm the file is what its `Content-Type` claims. SVG is deliberately not
 * accepted: an SVG can carry script, and serving it from our origin would give
 * it the app's privileges.
 */
export function sniffImageMime(bytes: Uint8Array): BlogImageMime | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => bytes[index] === byte)) return "image/png";

  const gif = String.fromCharCode(...bytes.slice(0, 6));
  if (gif === "GIF87a" || gif === "GIF89a") return "image/gif";

  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";

  return null;
}

export function blogImageUrl(id: string): string {
  return `/api/blog/images/${id}`;
}

/** Only same-origin, absolute-path images are rendered or saved. */
export function isSafeImageUrl(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\") || value.includes("..")) return false;
  if (/[\s<>"']/.test(value)) return false;
  return value.length <= 300;
}
