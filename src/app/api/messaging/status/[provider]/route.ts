import { createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { mapProviderStatus } from "@/lib/messaging";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { applyDeliveryStatus } from "@/lib/repositories/message-deliveries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Provider = "africastalking" | "twilio" | "meta";

function sameSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sameSignature(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function tenantForRequest() {
  const slug = (await headers()).get("x-tenant-slug");
  if (!slug) return null;
  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant || tenant.status !== "active") return null;
  return tenant;
}

async function readPayload(request: Request): Promise<Record<string, string>> {
  const text = (await request.text()).slice(0, 32_000);
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return Object.fromEntries(
          Object.entries(parsed).map(([key, value]) => [
            key,
            typeof value === "string" ? value : String(value ?? ""),
          ]),
        );
      }
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

/** Meta's webhook verification handshake. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  if (provider !== "meta") {
    return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
  }

  const verifyToken = process.env.META_WHATSAPP_VERIFY_TOKEN?.trim();
  if (!verifyToken) {
    return NextResponse.json(
      { error: "WhatsApp webhooks are not configured." },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && sameSecret(token, verifyToken)) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return NextResponse.json({ error: "Verification failed." }, { status: 403 });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await params;
  if (!["africastalking", "twilio", "meta"].includes(rawProvider)) {
    return NextResponse.json({ error: "Unknown provider." }, { status: 404 });
  }
  const provider = rawProvider as Provider;

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const limit = rateLimit(
    `messaging-status:${ip}`,
    RATE_LIMITS.messagingStatusPerIp.limit,
    RATE_LIMITS.messagingStatusPerIp.windowMs,
  );
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const tenant = await tenantForRequest();
  if (!tenant) return NextResponse.json({ error: "Unknown school." }, { status: 404 });

  if (provider === "africastalking") {
    const expected =
      process.env.AFRICASTALKING_WEBHOOK_SECRET?.trim() ||
      process.env.MESSAGING_STATUS_SECRET?.trim();
    if (!expected) {
      return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
    }
    const url = new URL(request.url);
    const provided = request.headers.get("x-messaging-secret") || url.searchParams.get("token");
    if (!sameSecret(provided, expected)) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const payload = await readPayload(request);
    const providerMessageId = payload.id || payload.messageId;
    if (!providerMessageId) {
      return NextResponse.json({ error: "Missing message id." }, { status: 400 });
    }
    const status = mapProviderStatus(payload.status ?? "");
    if (!status) {
      return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    }
    const updated = await applyDeliveryStatus({
      tenantId: tenant.id,
      provider: "africastalking",
      providerMessageId,
      status,
      error: payload.failureReason || payload.reason || null,
    });
    return NextResponse.json({ received: true, updated });
  }

  if (provider === "twilio") {
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    if (!authToken) {
      return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
    }

    const raw = (await request.text()).slice(0, 32_000);
    const values = Object.fromEntries(new URLSearchParams(raw));
    const signature = request.headers.get("x-twilio-signature");
    const data = Object.keys(values)
      .sort()
      .reduce((accumulator, key) => `${accumulator}${key}${values[key]}`, request.url);
    const expected = createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64");
    if (!sameSignature(signature, expected)) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const providerMessageId = values.MessageSid;
    if (!providerMessageId) {
      return NextResponse.json({ error: "Missing MessageSid." }, { status: 400 });
    }
    const status = mapProviderStatus(values.MessageStatus ?? "");
    if (!status) {
      return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    }
    const updated = await applyDeliveryStatus({
      tenantId: tenant.id,
      provider: "twilio",
      providerMessageId,
      status,
      error: values.ErrorMessage || values.ErrorCode || null,
    });
    return NextResponse.json({ received: true, updated });
  }

  // Meta signs the exact bytes with the app secret.
  const appSecret = process.env.META_WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }
  const raw = (await request.text()).slice(0, 32_000);
  const signature = request.headers.get("x-hub-signature-256");
  const expected = `sha256=${createHmac("sha256", appSecret).update(raw, "utf8").digest("hex")}`;
  if (!sameSignature(signature, expected)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  type MetaStatus = { id?: unknown; status?: unknown; errors?: Array<{ message?: unknown }> };
  const entries = (body as { entry?: unknown })?.entry;
  const statuses: MetaStatus[] = [];
  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const changes = (entry as { changes?: unknown })?.changes;
      if (!Array.isArray(changes)) continue;
      for (const change of changes) {
        const value = (change as { value?: { statuses?: unknown } })?.value;
        if (Array.isArray(value?.statuses)) statuses.push(...(value.statuses as MetaStatus[]));
      }
    }
  }

  let updated = 0;
  for (const item of statuses) {
    const id = typeof item.id === "string" ? item.id : "";
    const status = mapProviderStatus(typeof item.status === "string" ? item.status : "");
    if (!id || !status) continue;
    const error = Array.isArray(item.errors)
      ? item.errors.map((entry) => String(entry?.message ?? "")).join("; ").slice(0, 300)
      : null;
    updated += await applyDeliveryStatus({
      tenantId: tenant.id,
      provider: "meta",
      providerMessageId: id,
      status,
      error,
    });
  }

  return NextResponse.json({ received: true, updated });
}
