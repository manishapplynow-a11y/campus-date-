import { NextResponse } from "next/server";
import type { Prisma, RoomStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Recent rooms (past + matched) for the room browser. */
export async function GET(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const status = new URL(req.url).searchParams.get("status");
  const where: Prisma.ChatRoomWhereInput = {};
  if (status && ["ACTIVE", "DECIDING", "MATCHED", "ENDED"].includes(status)) where.status = status as RoomStatus;
  const sel = { select: { id: true, displayName: true } } as const;
  const rooms = await prisma.chatRoom.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 60,
    include: { userA: sel, userB: sel, _count: { select: { messages: true } } },
  });
  return NextResponse.json({
    rooms: rooms.map((r) => ({
      id: r.id,
      pool: r.pool,
      status: r.status,
      createdAt: r.createdAt,
      endReason: r.endReason,
      messages: r._count.messages,
      a: r.userA,
      b: r.userB,
    })),
  });
}
