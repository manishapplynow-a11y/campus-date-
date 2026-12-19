import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";
import { findActiveBlindRoomForUser, getQueueCounts, touchUser } from "@/lib/engine";
import { getMaintenanceMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Heartbeat + live queue counts + active blind room check. */
export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const uid = auth.user.id;

  await touchUser(uid);
  // Keep queue entry alive if user is currently searching
  const q = await prisma.queueEntry.updateMany({ where: { userId: uid }, data: { lastSeenAt: new Date() } });
  const [counts, maintenance, activeRoomId] = await Promise.all([
    getQueueCounts(),
    getMaintenanceMode(),
    findActiveBlindRoomForUser(uid),
  ]);

  return NextResponse.json({
    counts,
    searching: q.count > 0 && !activeRoomId,
    maintenance,
    activeRoomId,
  });
}
