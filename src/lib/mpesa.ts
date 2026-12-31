import { parseMoneyToCents } from "./money";

export type NormalizedMpesaPayment = {
  transId: string;
  amountCents: number;
  accountReference: string | null;
  msisdn: string | null;
  transTime: string | null;
  rawPayload: string;
  checkoutRequestId: string | null;
  merchantRequestId: string | null;
  providerStatus: string;
  shortCode: string | null;
  source: "C2B" | "STK";
};

export type MpesaNormalization =
  | { kind: "payment"; payment: NormalizedMpesaPayment }
  | { kind: "ignored"; reason: string }
  | { kind: "invalid"; reason: string };

function asString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function toCents(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return parseMoneyToCents(value.toFixed(2));
  }
  if (typeof value === "string") return parseMoneyToCents(value);
  return null;
}

function raw(payload: unknown): string {
  try {
    return JSON.stringify(payload).slice(0, 4000);
  } catch {
    return "";
  }
}

/**
 * Accepts both payload shapes Daraja sends:
 *  - C2B confirmation: { TransID, TransAmount, BillRefNumber, MSISDN, TransTime }
 *  - STK callback:     { Body: { stkCallback: { ResultCode, CallbackMetadata } } }
 *
 * The tenant is never read from the payload; it comes from the request host.
 */
export function normalizeMpesaCallback(payload: unknown): MpesaNormalization {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { kind: "invalid", reason: "Body must be a JSON object." };
  }

  const root = payload as Record<string, unknown>;

  // C2B paybill / buy-goods confirmation.
  const receiptValue =
    root.TransID ?? root.TransactionID ?? root.TransactionId ??
    root.ReceiptNo ?? root.receiptNo ?? root.MpesaReceiptNumber;
  if (receiptValue !== undefined) {
    const transId = asString(receiptValue);
    const amountCents = toCents(
      root.TransAmount ?? root.Amount ?? root.amount ?? root.PaidIn,
    );
    if (!transId || !amountCents) {
      return { kind: "invalid", reason: "C2B payload is missing TransID or a valid TransAmount." };
    }
    return {
      kind: "payment",
      payment: {
        transId,
        amountCents,
        accountReference:
          asString(root.BillRefNumber) ??
          asString(root.InvoiceNumber) ??
          asString(root.AccountReference) ??
          asString(root.BillReferenceNumber),
        msisdn: asString(root.MSISDN) ?? asString(root.PhoneNumber),
        transTime: asString(root.TransTime) ?? asString(root.TransactionDate),
        rawPayload: raw(payload),
        checkoutRequestId: null,
        merchantRequestId: null,
        providerStatus: "COMPLETED",
        shortCode:
          asString(root.BusinessShortCode) ??
          asString(root.ShortCode) ??
          asString(root.PaybillNumber),
        source: "C2B",
      },
    };
  }

  // STK push result.
  const body = root.Body as Record<string, unknown> | undefined;
  const stk = body?.stkCallback as Record<string, unknown> | undefined;
  if (stk) {
    const resultCode = stk.ResultCode;
    if (typeof resultCode === "number" && resultCode !== 0) {
      return {
        kind: "ignored",
        reason: `STK result ${resultCode}: ${asString(stk.ResultDesc) ?? "not successful"}`,
      };
    }

    const metadata = stk.CallbackMetadata as { Item?: unknown } | undefined;
    const items = Array.isArray(metadata?.Item) ? metadata.Item : [];
    const values = new Map<string, unknown>();
    for (const item of items) {
      if (item && typeof item === "object") {
        const entry = item as { Name?: unknown; Value?: unknown };
        if (typeof entry.Name === "string") values.set(entry.Name, entry.Value);
      }
    }

    const transId = asString(values.get("MpesaReceiptNumber"));
    const amountCents = toCents(values.get("Amount"));
    if (!transId || !amountCents) {
      return { kind: "invalid", reason: "STK callback has no receipt number or amount." };
    }
    return {
      kind: "payment",
      payment: {
        transId,
        amountCents,
        accountReference:
          asString(values.get("AccountReference")) ??
          asString(values.get("BillReferenceNumber")),
        msisdn: asString(values.get("PhoneNumber")),
        transTime: asString(values.get("TransactionDate")),
        rawPayload: raw(payload),
        checkoutRequestId: asString(stk.CheckoutRequestID),
        merchantRequestId: asString(stk.MerchantRequestID),
        providerStatus: "COMPLETED",
        shortCode:
          asString(stk.BusinessShortCode) ??
          asString(values.get("BusinessShortCode")),
        source: "STK",
      },
    };
  }

  return { kind: "invalid", reason: "Unrecognised M-Pesa callback shape." };
}
