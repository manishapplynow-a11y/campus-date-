import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/OnboardingForm";

export default async function OnboardingPage() {
  const user = await requirePageUser({ allowUnonboarded: true });
  if (user.role === "ADMIN") redirect("/admin");
  if (user.onboardedAt && user.pool) redirect("/lobby");
  return <OnboardingForm />;
}
