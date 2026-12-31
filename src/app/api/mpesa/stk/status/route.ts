import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { queryStkPush } from "@/lib/daraja";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function secretMatches(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!secretMatches(
    request.headers.get("x-mpesa-secret"),
    process.env.MPESA_CALLBACK_SECRET,
  )) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { checkoutRequestId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const checkoutRequestId =
    typeof body.checkoutRequestId === "string" ? body.checkoutRequestId.trim() : "";
  if (!checkoutRequestId) {
    return NextResponse.json({ error: "checkoutRequestId is required." }, { status: 400 });
  }

  const pending = await prisma.mpesaStkRequest.findUnique({
    where: { checkoutRequestId },
  });
  if (!pending) {
    return NextResponse.json({ error: "Unknown STK request." }, { status: 404 });
  }

  try {
    const mpesa = await prisma.tenant.findUnique({
      where: { id: pending.tenantId },
      select: {
        mpesaShortCode: true,
        mpesaConsumerKey: true,
        mpesaConsumerSecret: true,
        mpesaPasskey: true,
      },
    });
    if (
      !mpesa?.mpesaShortCode ||
      !mpesa.mpesaConsumerKey ||
      !mpesa.mpesaConsumerSecret ||
      !mpesa.mpesaPasskey
    ) {
      return NextResponse.json({ error: "M-Pesa settings are incomplete." }, { status: 503 });
    }
    const result = await queryStkPush(checkoutRequestId, {
      shortCode: mpesa.mpesaShortCode,
      consumerKey: mpesa.mpesaConsumerKey,
      consumerSecret: mpesa.mpesaConsumerSecret,
      passkey: mpesa.mpesaPasskey,
    });
    const resultCode =
      typeof result.ResultCode === "number"
        ? result.ResultCode
        : typeof result.ResultCode === "string"
          ? Number(result.ResultCode)
          : null;
    const status =
      resultCode === 0
        ? "SUCCESS"
        : resultCode !== null
          ? "FAILED"
          : "PENDING";
    await prisma.mpesaStkRequest.update({
      where: { id: pending.id },
      data: {
        status,
        resultCode,
        resultDescription:
          typeof result.ResultDesc === "string" ? result.ResultDesc.slice(0, 500) : null,
        rawResponse: JSON.stringify(result).slice(0, 4000),
      },
    });
    return NextResponse.json({ ok: true, status, resultCode });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not query Daraja.",
    }, { status: 502 });
  }
}
