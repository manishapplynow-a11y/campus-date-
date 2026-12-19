import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth/session";
import { getAdminLiveSnapshot } from "@/lib/engine";
import { flaggedUserIds } from "@/lib/admin";
import { getMaintenanceMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [totalUsers, onboarded, suspended, banned, newToday, activeMatches, roomsToday, blocksToday, flagged, maintenance] =
    await Promise.all([
      prisma.user.count({ where: { role: "USER" } }),
      prisma.user.count({ where: { role: "USER", onboardedAt: { not: null } } }),
      prisma.user.count({ where: { status: "SUSPENDED" } }),
      prisma.user.count({ where: { status: "BANNED" } }),
      prisma.user.count({ where: { createdAt: { gte: since } } }),
      prisma.match.count({ where: { active: true } }),
      prisma.chatRoom.count({ where: { createdAt: { gte: since } } }),
      prisma.block.count({ where: { createdAt: { gte: since } } }),
      flaggedUserIds(),
      getMaintenanceMode(),
    ]);

  return NextResponse.json({
    totals: { totalUsers, onboarded, suspended, banned, newToday, activeMatches, roomsToday, blocksToday, flagged: flagged.size },
    maintenance,
    live: await getAdminLiveSnapshot(),
  });
}
