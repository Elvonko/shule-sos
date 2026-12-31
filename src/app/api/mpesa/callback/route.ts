import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { normalizeMpesaCallback } from "@/lib/mpesa";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { ingestMpesaTransaction } from "@/lib/repositories/fees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(message: string, status = 200) {
  return NextResponse.json(
    { ResultCode: status === 200 ? 0 : 1, ResultDesc: message },
    { status },
  );
}

function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(_request: Request) {
  const ip = await getClientIp();
  const limit = rateLimit(
    `mpesa:${ip}`,
    RATE_LIMITS.mpesaPerIp.limit,
    RATE_LIMITS.mpesaPerIp.windowMs,
  );
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const expected = process.env.MPESA_CALLBACK_SECRET;
  if (!expected) {
    console.error("[mpesa] MPESA_CALLBACK_SECRET is not configured");
    return reply("Reconciliation is not configured.", 503);
  }

  const requestHeaders = await headers();
  if (!secretMatches(requestHeaders.get("x-mpesa-secret"), expected)) {
    return reply("Unauthorized.", 401);
  }

  // The tenant comes from the host (or ?tenant= on localhost), never the payload.
  const slug = requestHeaders.get("x-tenant-slug");
  if (!slug) return reply("Unknown school.", 404);

  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant || tenant.status !== "active") return reply("Unknown school.", 404);
  if (!tenant.mpesaEnabled) return reply("M-Pesa is not enabled for this school.", 503);
  if (!tenant.mpesaShortCode) return reply("M-Pesa PayBill number is not configured.", 503);

  let payload: unknown;
  try {
    payload = await _request.json();
  } catch {
    return reply("Invalid JSON body.", 400);
  }

  const normalized = normalizeMpesaCallback(payload);
  if (normalized.kind === "ignored") {
    return reply(normalized.reason);
  }
  if (normalized.kind === "invalid") {
    return reply(normalized.reason, 400);
  }

  const { payment } = normalized;
  if (
    payment.source === "C2B" &&
    (!payment.shortCode || payment.shortCode !== tenant.mpesaShortCode)
  ) {
    return reply("Payment does not belong to this school's PayBill.", 422);
  }
  if (
    payment.source === "STK" &&
    payment.shortCode &&
    payment.shortCode !== tenant.mpesaShortCode
  ) {
    return reply("Payment does not belong to this school's PayBill.", 422);
  }
  if (payment.source === "STK" && payment.checkoutRequestId) {
    const stkRequest = await prisma.mpesaStkRequest.findUnique({
      where: { checkoutRequestId: payment.checkoutRequestId },
      select: { tenantId: true, shortCode: true },
    });
    if (stkRequest && stkRequest.tenantId !== tenant.id) {
      return reply("STK payment belongs to another school.", 422);
    }
    if (stkRequest?.shortCode && stkRequest.shortCode !== tenant.mpesaShortCode) {
      return reply("STK payment does not belong to this school's PayBill.", 422);
    }
  }
  try {
    const result = await ingestMpesaTransaction(tenant.id, tenant.currency, payment);
    const transaction = result.transaction;
    const matched = transaction.status === "MATCHED";

    await audit({
      tenantId: tenant.id,
      actorUserId: null,
      action: result.duplicate ? "mpesa.duplicate" : "mpesa.received",
      entityType: "MpesaTransaction",
      entityId: transaction.id,
      summary: result.duplicate
        ? `Ignored duplicate M-Pesa receipt ${payment.transId}`
        : `Received M-Pesa receipt ${payment.transId} (${tenant.currency} ${(payment.amountCents / 100).toFixed(2)})${matched ? " and matched it automatically" : "; queued for review"}`,
      metadata: {
        transId: payment.transId,
        amountCents: payment.amountCents,
        accountReference: payment.accountReference,
        status: transaction.status,
        paymentId: transaction.paymentId,
      },
      ip,
      userAgent: await getUserAgent(),
    });

    return reply(
      result.duplicate
        ? "Duplicate receipt ignored."
        : matched
          ? "Receipt matched and applied."
          : "Receipt queued for review.",
    );
  } catch (error) {
    console.error("[mpesa] callback failed", error);
    return reply("Could not process the callback.", 500);
  }
}
