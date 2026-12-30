"use server";

import { prisma } from "@/lib/db";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { marketingLeadSchema } from "@/lib/validators";

export type DemoFormState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
};

const MAX_MESSAGE = "Keep it under 2000 characters.";

export async function requestDemoAction(
  _previous: DemoFormState,
  formData: FormData,
): Promise<DemoFormState> {
  // Bots fill hidden inputs; humans leave them empty. Pretend success so the
  // bot does not learn that it was filtered.
  const trap = String(formData.get("company_website") ?? "").trim();
  if (trap) return { saved: true };

  const parsed = marketingLeadSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? undefined,
    school: formData.get("school"),
    learners: formData.get("learners") ?? undefined,
    message: formData.get("message"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    return {
      error: fieldErrors.message?.includes(MAX_MESSAGE)
        ? MAX_MESSAGE
        : "Check the highlighted fields and try again.",
      fieldErrors,
    };
  }

  const ip = await getClientIp();
  const limited = rateLimit(
    `lead:${ip}`,
    RATE_LIMITS.leadPerIp.limit,
    RATE_LIMITS.leadPerIp.windowMs,
  );
  if (!limited.ok) {
    return {
      error: `Too many requests from this connection. Try again in ${limited.retryAfterSeconds} seconds.`,
    };
  }

  try {
    await prisma.marketingLead.create({
      data: {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: parsed.data.email,
        phone: parsed.data.phone ?? null,
        school: parsed.data.school,
        learners: parsed.data.learners ?? null,
        message: parsed.data.message,
        source: "contact",
      },
    });
  } catch {
    return { error: "We could not save your request. Please email elvinobongot@gmail.com" };
  }

  return { saved: true };
}
