import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeMpesaCallback } from "@/lib/mpesa";
import { ingestMpesaTransaction, retryDueMpesaMatches } from "@/lib/repositories/fees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function secretMatches(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function authorized(request: Request): Promise<boolean> {
  return secretMatches(
    request.headers.get("x-mpesa-secret"),
    process.env.MPESA_CALLBACK_SECRET,
  );
}

export async function GET(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const result = await retryDueMpesaMatches();
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const url = new URL(request.url);
  const tenantSlug = url.searchParams.get("tenant");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant is required." }, { status: 400 });
  }
  const tenant = await prisma.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant || tenant.status !== "active") {
    return NextResponse.json({ error: "Unknown school." }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  let transactions: unknown[] | null = null;
  try {
    if (contentType.includes("text/csv") || contentType.includes("application/csv")) {
      const text = await request.text();
      const lines = text.split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 2) transactions = [];
      else {
        const parseRow = (line: string): string[] => {
          const values: string[] = [];
          let value = "";
          let quoted = false;
          for (let index = 0; index < line.length; index += 1) {
            const char = line[index];
            if (char === '"' && line[index + 1] === '"') {
              value += '"';
              index += 1;
            } else if (char === '"') {
              quoted = !quoted;
            } else if (char === "," && !quoted) {
              values.push(value.trim());
              value = "";
            } else {
              value += char;
            }
          }
          values.push(value.trim());
          return values;
        };
        const headers = parseRow(lines[0]).map((header) => header.trim());
        transactions = lines.slice(1).map((line) => {
          const values = parseRow(line);
          return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
        });
      }
    } else {
      const body = await request.json();
      transactions = Array.isArray(body)
        ? body
        : body && typeof body === "object" && Array.isArray((body as { transactions?: unknown }).transactions)
          ? (body as { transactions: unknown[] }).transactions
          : null;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON or CSV." }, { status: 400 });
  }
  if (!transactions) {
    return NextResponse.json({ error: "Provide a transactions array." }, { status: 400 });
  }

  let imported = 0;
  let matched = 0;
  let duplicates = 0;
  let invalid = 0;
  for (const item of transactions.slice(0, 5000)) {
    const normalized = normalizeMpesaCallback(item);
    if (normalized.kind !== "payment") {
      invalid += 1;
      continue;
    }
    if (
      normalized.payment.source === "C2B" &&
      (!tenant.mpesaEnabled ||
        !tenant.mpesaShortCode ||
        normalized.payment.shortCode !== tenant.mpesaShortCode)
    ) {
      invalid += 1;
      continue;
    }
    const result = await ingestMpesaTransaction(tenant.id, tenant.currency, normalized.payment);
    imported += 1;
    if (result.duplicate) duplicates += 1;
    if (result.transaction.status === "MATCHED") matched += 1;
  }

  const retry = await retryDueMpesaMatches();
  return NextResponse.json({
    ok: true,
    imported,
    matched,
    duplicates,
    invalid,
    retried: retry,
  });
}
