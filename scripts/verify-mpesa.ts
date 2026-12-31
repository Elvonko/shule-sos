import { PrismaClient } from "@prisma/client";

try {
  process.loadEnvFile();
} catch {
  // DATABASE_URL may already be exported.
}

const base = process.env.SMOKE_URL || "http://localhost:3000";
const secret = process.env.MPESA_CALLBACK_SECRET;
const prisma = new PrismaClient();

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`PASS  ${name}`);
  else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function post(
  body: unknown,
  options: { secretHeader?: string | null; tenant?: string } = {},
): Promise<{ status: number; body: string }> {
  const tenant = options.tenant ?? "kianda";
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.secretHeader !== null) {
    headers["x-mpesa-secret"] = options.secretHeader ?? secret ?? "";
  }
  const response = await fetch(
    `${base}/api/mpesa/callback?tenant=${encodeURIComponent(tenant)}`,
    { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) },
  );
  return { status: response.status, body: await response.text() };
}

async function main() {
  if (!secret) {
    console.error("MPESA_CALLBACK_SECRET is not set. Add it to .env and restart the dev server.");
    process.exitCode = 1;
    return;
  }

  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "kianda" } });
  const invoice = await prisma.invoice.findFirstOrThrow({
    where: { tenantId: tenant.id, status: { in: ["ISSUED", "PARTIAL"] } },
    orderBy: { invoiceNo: "asc" },
  });

  const stamp = Date.now().toString(36).toUpperCase();
  const matchedId = `VERIFY-MATCH-${stamp}`;
  const unmatchedId = `VERIFY-OPEN-${stamp}`;
  const exceededId = `VERIFY-EXCEEDED-${stamp}`;
  const stkId = `VERIFY-STK-${stamp}`;
  const failedId = `VERIFY-FAIL-${stamp}`;
  const allIds = [matchedId, unmatchedId, exceededId, stkId, failedId];
  const createdPaymentIds: string[] = [];

  try {
    const badSecret = await post(
      { TransID: `${matchedId}-BAD`, TransAmount: "1.00" },
      { secretHeader: "not-the-secret" },
    );
    check("bad callback secret is rejected", badSecret.status === 401, `status ${badSecret.status}`);

    const noSecret = await post(
      { TransID: `${matchedId}-NONE`, TransAmount: "1.00" },
      { secretHeader: null },
    );
    check("missing callback secret is rejected", noSecret.status === 401, `status ${noSecret.status}`);

    const unknownSchool = await post(
      { TransID: `${matchedId}-TENANT`, TransAmount: "1.00" },
      { tenant: "no-such-school" },
    );
    check("unknown tenant is rejected", unknownSchool.status === 404, `status ${unknownSchool.status}`);

    const invalidJson = await post("{not json", { tenant: "kianda" });
    check("invalid JSON is rejected", invalidJson.status === 400, `status ${invalidJson.status}`);

    const unmatchedShape = await post({ hello: "world" });
    check("unrecognised payload is rejected", unmatchedShape.status === 400, `status ${unmatchedShape.status}`);

    const c2b = {
      TransactionType: "Pay Bill",
      TransID: matchedId,
      TransTime: "20260112120000",
      TransAmount: "1.00",
      BusinessShortCode: "174379",
      BillRefNumber: invoice.invoiceNo,
      InvoiceNumber: "",
      MSISDN: "254700000000",
      FirstName: "Test",
    };

    const first = await post(c2b);
    check("invoice-number reference is accepted", first.status === 200, `status ${first.status} ${first.body}`);

    const row = await prisma.mpesaTransaction.findUnique({
      where: { tenantId_transId: { tenantId: tenant.id, transId: matchedId } },
    });
    check("callback is stored", !!row);
    check("receipt is auto-matched to the invoice", row?.status === "MATCHED", row?.status);
    check("matched receipt links a payment", !!row?.paymentId);

    if (row?.paymentId) {
      createdPaymentIds.push(row.paymentId);
      const payment = await prisma.payment.findUnique({ where: { id: row.paymentId } });
      check("payment stores the M-Pesa receipt as its reference", payment?.reference === matchedId);
      check("payment amount equals the callback amount", payment?.amountCents === 100);
      check("payment is attached to the invoice", payment?.invoiceId === invoice.id);
      check("payment method is MPESA", payment?.method === "MPESA");
      check("payment has no human receiver", payment?.receivedByUserId === null);
    }

    const paidAfterMatch = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { paidCents: true },
    });
    check("invoice balance is reduced", paidAfterMatch.paidCents === invoice.paidCents + 100);

    const concurrentDuplicates = await Promise.all([post(c2b), post(c2b)]);
    check(
      "concurrent duplicate callbacks are accepted with 200",
      concurrentDuplicates.every((response) => response.status === 200),
      concurrentDuplicates.map((response) => response.status).join(", "),
    );
    const duplicateCount = await prisma.mpesaTransaction.count({
      where: { tenantId: tenant.id, transId: matchedId },
    });
    check("duplicate callback creates no extra receipt row", duplicateCount === 1);
    const duplicatePayments = await prisma.payment.count({
      where: { tenantId: tenant.id, reference: matchedId },
    });
    check("duplicate callback creates no extra payment", duplicatePayments === 1);
    const paidAfterDuplicate = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { paidCents: true },
    });
    check("duplicate callback does not move the balance", paidAfterDuplicate.paidCents === invoice.paidCents + 100);

    const exceeded = await post({
      TransID: exceededId,
      TransAmount: "999999.00",
      BusinessShortCode: "174379",
      BillRefNumber: invoice.invoiceNo,
      MSISDN: "254700000003",
      TransTime: "20260112121500",
    });
    check("over-balance callback is accepted and queued", exceeded.status === 200, `status ${exceeded.status}`);
    const exceededRow = await prisma.mpesaTransaction.findUnique({
      where: { tenantId_transId: { tenantId: tenant.id, transId: exceededId } },
    });
    check("over-balance callback is not auto-matched", exceededRow?.status === "UNMATCHED", exceededRow?.status);
    check("over-balance callback has no payment", exceededRow?.paymentId === null);

    const unmatched = await post({
      TransID: unmatchedId,
      TransAmount: "1.00",
      BusinessShortCode: "174379",
      BillRefNumber: "NO-SUCH-REFERENCE",
      MSISDN: "254700000002",
      TransTime: "20260112121000",
    });
    check("unmatched reference is accepted and queued", unmatched.status === 200, `status ${unmatched.status}`);
    const unmatchedRow = await prisma.mpesaTransaction.findUnique({
      where: { tenantId_transId: { tenantId: tenant.id, transId: unmatchedId } },
    });
    check("unmatched receipt waits for review", unmatchedRow?.status === "UNMATCHED", unmatchedRow?.status);
    check("unmatched receipt has no payment", unmatchedRow?.paymentId === null);

    const stk = await post({
      Body: {
        stkCallback: {
          MerchantRequestID: "verify",
          CheckoutRequestID: "verify",
          ResultCode: 0,
          ResultDesc: "The service request is processed successfully.",
          CallbackMetadata: {
            Item: [
              { Name: "Amount", Value: 250.5 },
              { Name: "MpesaReceiptNumber", Value: stkId },
              { Name: "TransactionDate", Value: 20260112120500 },
              { Name: "PhoneNumber", Value: 254700000001 },
            ],
          },
        },
      },
    });
    check("successful STK callback is accepted", stk.status === 200, `status ${stk.status}`);
    const stkRow = await prisma.mpesaTransaction.findUnique({
      where: { tenantId_transId: { tenantId: tenant.id, transId: stkId } },
    });
    check("STK amount is converted to cents", stkRow?.amountCents === 25050, String(stkRow?.amountCents));
    check("STK receipt without a reference needs review", stkRow?.status === "UNMATCHED", stkRow?.status);

    const failed = await post({
      Body: {
        stkCallback: {
          MerchantRequestID: "verify",
          CheckoutRequestID: "verify",
          ResultCode: 1032,
          ResultDesc: "Request cancelled by user",
        },
      },
    });
    check("cancelled STK callback gets a 200 so Daraja stops retrying", failed.status === 200);
    const failedCount = await prisma.mpesaTransaction.count({
      where: { tenantId: tenant.id, transId: failedId },
    });
    check("cancelled STK callback is not stored", failedCount === 0);
  } finally {
    const rows = await prisma.mpesaTransaction.findMany({
      where: { tenantId: tenant.id, transId: { in: allIds } },
      select: { id: true, paymentId: true },
    });
    const paymentIds = rows
      .map((row) => row.paymentId)
      .filter((id): id is string => !!id)
      .concat(createdPaymentIds);

    await prisma.mpesaTransaction.deleteMany({
      where: { tenantId: tenant.id, transId: { in: allIds } },
    });
    if (paymentIds.length > 0) {
      await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
    }
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { paidCents: invoice.paidCents, status: invoice.status },
    });
    await prisma.auditLog.deleteMany({
      where: {
        tenantId: tenant.id,
        action: { startsWith: "mpesa." },
        OR: allIds.map((transId) => ({ metadata: { contains: transId } })),
      },
    });
  }

  if (failures > 0) {
    console.error(`\n${failures} M-Pesa check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("\nAll M-Pesa reconciliation checks passed.");
  }
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
