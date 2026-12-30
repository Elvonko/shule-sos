import { requireSchoolFeature } from "@/lib/require-feature";

export default async function StudentsFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("students");
  return children;
}
