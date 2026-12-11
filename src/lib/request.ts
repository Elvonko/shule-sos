import { headers } from "next/headers";

export async function getClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    requestHeaders.get("x-real-ip")?.trim() ||
    requestHeaders.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

export async function getUserAgent(): Promise<string> {
  const requestHeaders = await headers();
  return (requestHeaders.get("user-agent") || "unknown").slice(0, 400);
}

/** Absolute origin of the current request, used for shareable invite links. */
export async function currentOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") || "localhost:3000";
  const forwarded = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwarded || (process.env.NODE_ENV === "production" ? "https" : "http");
  return `${proto}://${host}`;
}

/** Only allow same-site absolute paths as post-login destinations. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/dashboard";
  if (!value.startsWith("/")) return "/dashboard";
  if (value.startsWith("//") || value.includes("\\")) return "/dashboard";
  return value;
}
