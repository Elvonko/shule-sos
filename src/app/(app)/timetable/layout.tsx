import { requireSchoolFeature } from "@/lib/require-feature";

export default async function TimetableFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("timetable");
  return children;
}
