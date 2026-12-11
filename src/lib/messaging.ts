import { randomUUID } from "node:crypto";

/**
 * Outbound SMS and WhatsApp, shared by the approval flow and the status
 * webhooks. Providers are selected with environment variables; without
 * credentials the development build prints to the server console and records a
 * `console` delivery, so the flow can be tested end to end without spending
 * credit or reaching a real handset.
 */

export const MESSAGE_CHANNELS = ["PORTAL", "SMS", "WHATSAPP"] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];
export type OutboundChannel = Exclude<MessageChannel, "PORTAL">;

export const OUTBOUND_CHANNELS: OutboundChannel[] = ["SMS", "WHATSAPP"];

/**
 * A Meta/Twilio-approved template used for business-initiated WhatsApp outside
 * the 24-hour customer-service window. `contentSid` is only used by Twilio;
 * Meta identifies the template by name and language.
 */
export type WhatsAppTemplateMessage = {
  name: string;
  language: string;
  params: string[];
  contentSid?: string | null;
};

export type OutboundMessage = {
  to: string;
  body: string;
  template?: WhatsAppTemplateMessage;
};

const MAX_TEMPLATE_PARAMS = 10;
const MAX_TEMPLATE_PARAM_LENGTH = 1024;

/** Parse the JSON arrays stored on templates and messages defensively. */
export function parseTemplateValues(raw: string | null | undefined): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .slice(0, MAX_TEMPLATE_PARAMS);
  } catch {
    return [];
  }
}

export function templateParamError(labels: string[], params: string[]): string | null {
  if (params.length !== labels.length) {
    return `This template needs ${labels.length} parameter${labels.length === 1 ? "" : "s"}.`;
  }
  if (params.some((value) => !value.trim())) {
    return "Fill every WhatsApp template parameter.";
  }
  if (params.some((value) => Array.from(value).length > MAX_TEMPLATE_PARAM_LENGTH)) {
    return `Keep each WhatsApp template parameter under ${MAX_TEMPLATE_PARAM_LENGTH} characters.`;
  }
  return null;
}

/** True when the guardian has asked the school not to use this channel. */
export function optOutReason(
  channel: OutboundChannel,
  guardian: { smsOptOut?: boolean; whatsappOptOut?: boolean },
): string | null {
  if (channel === "SMS" && guardian.smsOptOut) return "Guardian opted out of SMS.";
  if (channel === "WHATSAPP" && guardian.whatsappOptOut) {
    return "Guardian opted out of WhatsApp.";
  }
  return null;
}

export function parseChannels(csv: string | null | undefined): MessageChannel[] {
  const values = (csv ?? "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value): value is MessageChannel =>
      (MESSAGE_CHANNELS as readonly string[]).includes(value),
    );
  return Array.from(new Set(values));
}

export function outboundChannels(csv: string | null | undefined): OutboundChannel[] {
  return parseChannels(csv).filter((channel): channel is OutboundChannel =>
    (OUTBOUND_CHANNELS as readonly string[]).includes(channel),
  );
}

export function channelsFromFlags(input: { sendSms: boolean; sendWhatsapp: boolean }): string {
  return [
    "PORTAL",
    ...(input.sendSms ? ["SMS"] : []),
    ...(input.sendWhatsapp ? ["WHATSAPP"] : []),
  ].join(",");
}

export function channelLabel(channel: string): string {
  if (channel === "WHATSAPP") return "WhatsApp";
  if (channel === "SMS") return "SMS";
  return "Portal";
}

/**
 * Kenyan numbers are commonly written 0712…, 254712…, +254712… and 00254….
 * Everything is stored as E.164 so the two providers receive the same shape.
 */
export function normalizePhone(input: string, defaultCountry = "254"): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (!digits) return null;

  if (digits.startsWith("+")) {
    digits = digits.slice(1);
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = `${defaultCountry}${digits.slice(1)}`;
  } else if (!digits.startsWith(defaultCountry) && digits.length === 9) {
    digits = `${defaultCountry}${digits}`;
  }

  if (!/^\d{10,15}$/.test(digits)) return null;
  return `+${digits}`;
}

export function maskPhone(phone: string): string {
  if (phone.length <= 6) return "•••";
  return `${phone.slice(0, 5)}•••${phone.slice(-2)}`;
}

/**
 * Provider errors are useful for staff but may echo the destination number.
 * Long digit runs are masked before the text is stored or shown in the UI.
 */
export function sanitizeProviderError(input: string): string {
  const cleaned = input
    .replace(/\d{9,15}/g, "•••")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
  return cleaned || "The provider rejected the message.";
}

function truncate(text: string, max: number): string {
  const characters = Array.from(text);
  if (characters.length <= max) return text;
  return `${characters.slice(0, max - 1).join("").trimEnd()}…`;
}

export function formatChannelBody(
  channel: OutboundChannel,
  title: string,
  body: string,
): string {
  const text = `${title}\n\n${body}`;
  const max = channel === "SMS" ? 480 : 4000;
  return truncate(text, max);
}

export type SendResult =
  | { ok: true; provider: string; providerMessageId: string }
  | { ok: false; provider: string; error: string };

type SmsProvider = "console" | "africastalking" | "twilio" | "unconfigured";
type WhatsAppProvider = "console" | "meta" | "twilio" | "unconfigured";

function smsProvider(): SmsProvider {
  const value = (process.env.SMS_PROVIDER ?? "").trim().toLowerCase();
  if (value === "africastalking" || value === "twilio") return value;
  return process.env.NODE_ENV === "production" ? "unconfigured" : "console";
}

function whatsappProvider(): WhatsAppProvider {
  const value = (process.env.WHATSAPP_PROVIDER ?? "").trim().toLowerCase();
  if (value === "meta" || value === "twilio") return value;
  return process.env.NODE_ENV === "production" ? "unconfigured" : "console";
}

function missing(provider: string, names: string[]): SendResult {
  const absent = names.filter((name) => !process.env[name]?.trim());
  return {
    ok: false,
    provider,
    error: `${provider} is not configured (${absent.join(", ") || "provider setting"}).`,
  };
}

async function readBody(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 300);
  } catch {
    return "";
  }
}

async function sendAfricasTalking(to: string, body: string): Promise<SendResult> {
  const provider = "africastalking";
  if (!process.env.AFRICASTALKING_API_KEY?.trim()) {
    return missing(provider, ["AFRICASTALKING_API_KEY"]);
  }
  if (!process.env.AFRICASTALKING_USERNAME?.trim()) {
    return missing(provider, ["AFRICASTALKING_USERNAME"]);
  }

  const payload = new URLSearchParams({
    username: process.env.AFRICASTALKING_USERNAME,
    to,
    message: body,
  });
  if (process.env.AFRICASTALKING_SENDER_ID?.trim()) {
    payload.set("from", process.env.AFRICASTALKING_SENDER_ID.trim());
  }

  try {
    const response = await fetch("https://api.africastalking.com/version1/messaging", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        apiKey: process.env.AFRICASTALKING_API_KEY,
      },
      body: payload,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await readBody(response);
    let data: {
      SMSMessageData?: {
        Recipients?: Array<{ status?: string; messageId?: string; number?: string }>;
      };
    } = {};
    try {
      data = JSON.parse(text);
    } catch {
      // The HTTP status below already carries the failure.
    }

    const recipient = data.SMSMessageData?.Recipients?.[0];
    if (!response.ok) {
      return { ok: false, provider, error: `HTTP ${response.status}: ${text}` };
    }
    if (recipient?.status?.toLowerCase() !== "success") {
      return {
        ok: false,
        provider,
        error: `Africa's Talking status ${recipient?.status ?? "unknown"}.`,
      };
    }
    return {
      ok: true,
      provider,
      providerMessageId: recipient.messageId ?? `at-${randomUUID()}`,
    };
  } catch (error) {
    return {
      ok: false,
      provider,
      error: error instanceof Error ? error.message : "Africa's Talking request failed.",
    };
  }
}

async function sendTwilio(
  provider: "sms" | "whatsapp",
  to: string,
  body: string,
  template?: WhatsAppTemplateMessage,
): Promise<SendResult> {
  const name = "twilio";
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!accountSid) return missing(name, ["TWILIO_ACCOUNT_SID"]);
  if (!authToken) return missing(name, ["TWILIO_AUTH_TOKEN"]);

  const from =
    provider === "sms"
      ? process.env.TWILIO_SMS_FROM?.trim()
      : process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (!from) {
    return missing(name, [
      provider === "sms" ? "TWILIO_SMS_FROM" : "TWILIO_WHATSAPP_FROM",
    ]);
  }

  if (provider === "whatsapp" && template && !template.contentSid) {
    return {
      ok: false,
      provider: name,
      error: "Twilio WhatsApp templates need a ContentSid on the template.",
    };
  }

  const payload = new URLSearchParams({
    To: provider === "whatsapp" ? `whatsapp:${to}` : to,
    From: from.startsWith("whatsapp:") ? from : provider === "whatsapp" ? `whatsapp:${from}` : from,
  });
  if (provider === "whatsapp" && template) {
    payload.set("ContentSid", template.contentSid!);
    if (template.params.length > 0) {
      payload.set(
        "ContentVariables",
        JSON.stringify(
          Object.fromEntries(template.params.map((value, index) => [String(index + 1), value])),
        ),
      );
    }
  } else {
    payload.set("Body", body);
  }

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: payload,
        signal: AbortSignal.timeout(15_000),
      },
    );
    const text = await readBody(response);
    let data: { sid?: string; message?: string } = {};
    try {
      data = JSON.parse(text);
    } catch {
      // Fall through to the HTTP error.
    }
    if (!response.ok || !data.sid) {
      return {
        ok: false,
        provider: name,
        error: `HTTP ${response.status}: ${data.message ?? text}`,
      };
    }
    return { ok: true, provider: name, providerMessageId: data.sid };
  } catch (error) {
    return {
      ok: false,
      provider: name,
      error: error instanceof Error ? error.message : "Twilio request failed.",
    };
  }
}

export function buildMetaTemplatePayload(
  to: string,
  template: WhatsAppTemplateMessage,
): Record<string, unknown> {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: template.name,
      language: { code: template.language },
      ...(template.params.length > 0
        ? {
            components: [
              {
                type: "body",
                parameters: template.params.map((text) => ({
                  type: "text",
                  text: text.slice(0, MAX_TEMPLATE_PARAM_LENGTH),
                })),
              },
            ],
          }
        : {}),
    },
  };
}

async function sendMetaWhatsApp(
  to: string,
  body: string,
  template?: WhatsAppTemplateMessage,
): Promise<SendResult> {
  const provider = "meta";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!phoneNumberId) return missing(provider, ["WHATSAPP_PHONE_NUMBER_ID"]);
  if (!accessToken) return missing(provider, ["WHATSAPP_ACCESS_TOKEN"]);

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          template
            ? buildMetaTemplatePayload(to, template)
            : {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to,
                type: "text",
                text: { preview_url: false, body },
              },
        ),
        signal: AbortSignal.timeout(15_000),
      },
    );
    const text = await readBody(response);
    let data: {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    } = {};
    try {
      data = JSON.parse(text);
    } catch {
      // Fall through to the HTTP error.
    }
    const id = data.messages?.[0]?.id;
    if (!response.ok || !id) {
      return {
        ok: false,
        provider,
        error: `HTTP ${response.status}: ${data.error?.message ?? text}`,
      };
    }
    return { ok: true, provider, providerMessageId: id };
  } catch (error) {
    return {
      ok: false,
      provider,
      error: error instanceof Error ? error.message : "WhatsApp request failed.",
    };
  }
}

export async function sendOutboundMessage(
  channel: OutboundChannel,
  input: OutboundMessage,
): Promise<SendResult> {
  if (channel === "SMS") {
    const provider = smsProvider();
    if (provider === "console") {
      console.info(
        `[messaging] console SMS to ${maskPhone(input.to)} (${Buffer.byteLength(input.body)} bytes)`,
      );
      return { ok: true, provider, providerMessageId: `console-${randomUUID()}` };
    }
    if (provider === "unconfigured") {
      return missing("sms", ["SMS_PROVIDER"]);
    }
    if (provider === "africastalking") return sendAfricasTalking(input.to, input.body);
    return sendTwilio("sms", input.to, input.body);
  }

  const provider = whatsappProvider();
  if (provider === "console") {
    console.info(
      input.template
        ? `[messaging] console WhatsApp template ${input.template.name} to ${maskPhone(input.to)} (${input.template.params.length} params)`
        : `[messaging] console WhatsApp to ${maskPhone(input.to)} (${Buffer.byteLength(input.body)} bytes)`,
    );
    return { ok: true, provider, providerMessageId: `console-${randomUUID()}` };
  }
  if (provider === "unconfigured") {
    return missing("whatsapp", ["WHATSAPP_PROVIDER"]);
  }
  if (provider === "meta") return sendMetaWhatsApp(input.to, input.body, input.template);
  return sendTwilio("whatsapp", input.to, input.body, input.template);
}

export type DeliveryStatus = "PENDING" | "SENT" | "DELIVERED" | "FAILED" | "SKIPPED";

/**
 * Providers spell the same state differently. Unknown states are ignored so a
 * new provider value cannot silently mark a message as delivered.
 */
export function mapProviderStatus(status: string): DeliveryStatus | null {
  const value = status.trim().toLowerCase();
  if (["queued", "accepted", "scheduled", "sending", "pending"].includes(value)) {
    return "PENDING";
  }
  if (["sent", "submitted", "success"].includes(value)) return "SENT";
  if (["delivered", "read"].includes(value)) return "DELIVERED";
  if (["failed", "undelivered", "rejected", "canceled", "cancelled", "error"].includes(value)) {
    return "FAILED";
  }
  return null;
}
