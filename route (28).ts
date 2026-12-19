import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "@/lib/auth/session";
import { getMaintenanceMode, setMaintenanceMode } from "@/lib/settings";
import { endRoom } from "@/lib/engine";
import { audit } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json({ maintenance: await getMaintenanceMode() });
}

const Body = z.object({ maintenance: z.boolean() });

export async function POST(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  await setMaintenanceMode(parsed.data.maintenance);

  if (parsed.data.maintenance) {
    // Clear waiting queue and end active blind chats immediately
    await prisma.queueEntry.deleteMany({});
    const live = await prisma.chatRoom.findMany({
      where: { status: { in: ["ACTIVE", "DECIDING"] } },
      select: { id: true },
    });
    for (const r of live) await endRoom(r.id, "ADMIN_FORCED", auth.user.id);
  }

  await audit(
    auth.user.id,
    parsed.data.maintenance ? "MAINTENANCE_ON" : "MAINTENANCE_OFF",
    `Admin turned maintenance mode ${parsed.data.maintenance ? "ON 🛠️" : "OFF ✅"}`,
  );
  return NextResponse.json({ ok: true, maintenance: parsed.data.maintenance });
}
