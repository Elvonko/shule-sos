"server-only";

type DarajaConfig = {
  consumerKey: string;
  consumerSecret: string;
  passkey: string;
  shortCode: string;
};

function config(override?: Partial<DarajaConfig>): DarajaConfig {
  const consumerKey = override?.consumerKey?.trim() || process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = override?.consumerSecret?.trim() || process.env.MPESA_CONSUMER_SECRET?.trim();
  const passkey = override?.passkey?.trim() || process.env.MPESA_PASSKEY?.trim();
  const shortCode = override?.shortCode?.trim() || process.env.MPESA_SHORTCODE?.trim();
  if (!consumerKey || !consumerSecret || !passkey || !shortCode) {
    throw new Error("M-Pesa Daraja credentials are not configured.");
  }
  return { consumerKey, consumerSecret, passkey, shortCode };
}

function darajaBaseUrl(): string {
  return process.env.MPESA_ENVIRONMENT?.trim().toLowerCase() === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

async function darajaRequest(url: string, options: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Daraja returned HTTP ${response.status}.`);
  }
  return body as Record<string, unknown>;
}

export async function getDarajaAccessToken(override?: Partial<DarajaConfig>): Promise<string> {
  const { consumerKey, consumerSecret } = config(override);
  const authorization = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
  const body = await darajaRequest(
    `${darajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${authorization}` }, cache: "no-store" },
  );
  const token = typeof body.access_token === "string" ? body.access_token : "";
  if (!token) throw new Error("Daraja did not return an access token.");
  return token;
}

export async function initiateStkPush(input: {
  phone: string;
  amountCents: number;
  accountReference: string;
  description: string;
  tenantMpesa?: Partial<DarajaConfig>;
}): Promise<{ merchantRequestId: string; checkoutRequestId: string }> {
  const { passkey, shortCode } = config(input.tenantMpesa);
  const token = await getDarajaAccessToken(input.tenantMpesa);
  const now = new Date();
  const timestamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const callbackUrl = process.env.MPESA_STK_CALLBACK_URL?.trim();
  if (!callbackUrl) throw new Error("MPESA_STK_CALLBACK_URL is not configured.");

  const body = await darajaRequest(
    `${darajaBaseUrl()}/mpesa/stkpush/v1/processrequest`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortCode,
        Password: Buffer.from(`${shortCode}${passkey}${timestamp}`).toString("base64"),
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: (input.amountCents / 100).toFixed(2),
        PartyA: input.phone,
        PartyB: shortCode,
        PhoneNumber: input.phone,
        CallBackURL: callbackUrl,
        AccountReference: input.accountReference.slice(0, 12),
        TransactionDesc: input.description.slice(0, 13),
      }),
    },
  );
  const merchantRequestId = typeof body.MerchantRequestID === "string" ? body.MerchantRequestID : "";
  const checkoutRequestId = typeof body.CheckoutRequestID === "string" ? body.CheckoutRequestID : "";
  if (!merchantRequestId || !checkoutRequestId) {
    throw new Error("Daraja did not return STK request identifiers.");
  }
  return { merchantRequestId, checkoutRequestId };
}

export async function queryStkPush(
  checkoutRequestId: string,
  override?: Partial<DarajaConfig>,
): Promise<Record<string, unknown>> {
  const { passkey, shortCode } = config(override);
  const token = await getDarajaAccessToken(override);
  const now = new Date();
  const timestamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  return darajaRequest(
    `${darajaBaseUrl()}/mpesa/stkpushquery/v1/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortCode,
        Password: Buffer.from(`${shortCode}${passkey}${timestamp}`).toString("base64"),
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      }),
    },
  );
}
