import { requireSchoolFeature } from "@/lib/require-feature";

export default async function CapitationFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("capitation");
  return children;
}
