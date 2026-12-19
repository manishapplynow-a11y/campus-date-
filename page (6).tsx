import { requirePageUser } from "@/lib/auth/session";
import { getMaintenanceMode } from "@/lib/settings";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { ChatRoom } from "@/components/chat/ChatRoom";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params }: { params: Promise<{ roomId: string }> }) {
  const user = await requirePageUser();
  const { roomId } = await params;
  if (user.status !== "ACTIVE" || (await getMaintenanceMode() && user.role !== "ADMIN")) return <MaintenanceScreen />;
  return <ChatRoom roomId={roomId} />;
}
