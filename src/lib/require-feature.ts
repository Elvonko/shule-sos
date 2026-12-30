import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getSchoolFeatures } from "@/lib/repositories/platform";
import type { SchoolFeature } from "@/lib/features";

export async function requireSchoolFeature(feature: SchoolFeature) {
  const context = await requireSession();
  if (!context.session.user.isSuperAdmin) {
    const features = await getSchoolFeatures(context.tenant.id);
    if (!features[feature]) notFound();
  }
  return context;
}
