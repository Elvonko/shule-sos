import { requireSchoolFeature } from "@/lib/require-feature";

export default async function MessagesFeatureLayout({ children }: { children: React.ReactNode }) {
  await requireSchoolFeature("messages");
  return children;
}
