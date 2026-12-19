import { requirePageAdmin } from "@/lib/auth/session";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Campus Date" };

export default async function AdminPage() {
  const admin = await requirePageAdmin();
  return <AdminDashboard adminName={admin.displayName ?? admin.email ?? admin.phone ?? "Admin"} adminId={admin.id} />;
}
