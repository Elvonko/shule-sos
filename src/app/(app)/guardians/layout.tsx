import { requireSchoolFeature } from "@/lib/require-feature";

export default async function GuardiansFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("guardians");
  return children;
}
