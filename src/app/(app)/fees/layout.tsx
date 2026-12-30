import { requireSchoolFeature } from "@/lib/require-feature";

export default async function FeesFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("fees");
  return children;
}
