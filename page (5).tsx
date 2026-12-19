import { requirePageUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { getMaintenanceMode } from "@/lib/settings";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { Lobby } from "@/components/Lobby";

export const dynamic = "force-dynamic";

export default async function LobbyPage() {
  const user = await requirePageUser();
  if (user.role === "ADMIN") redirect("/admin");
  if (user.status !== "ACTIVE") return <StatusScreen status={user.status} note={user.statusNote} />;
  if (await getMaintenanceMode()) return <MaintenanceScreen />;
  return <Lobby name={user.displayName ?? "friend"} emoji={user.avatarEmoji ?? "💖"} pool={user.pool!} />;
}

function StatusScreen({ status, note }: { status: string; note: string | null }) {
  return (
    <div className="glass mx-auto mt-16 max-w-md rounded-[2rem] p-8 text-center">
      <div className="text-5xl">⛔</div>
      <h1 className="mt-4 text-2xl font-extrabold">Account {status.toLowerCase()}</h1>
      <p className="mt-2 text-sm text-ink-muted">{note || "Your account has been restricted by an administrator."}</p>
    </div>
  );
}
