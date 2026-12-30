import { requireSchoolFeature } from "@/lib/require-feature";

export default async function AttendanceFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("attendance");
  return children;
}
