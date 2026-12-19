import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth/session";
import { toAdminDTO } from "@/lib/messages";

export const dynamic = "force-dynamic";

/** Full room transcript (text + voice) for moderation. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const sel = { select: { id: true, displayName: true, email: true, phone: true, avatarEmoji: true } } as const;
  const room = await prisma.chatRoom.findUnique({
    where: { id },
    include: { userA: sel, userB: sel, messages: { orderBy: { createdAt: "asc" }, take: 2000 }, calls: { orderBy: { startedAt: "desc" } } },
  });
  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  const names = new Map([
    [room.userAId, room.userA.displayName ?? room.userA.email ?? "A"],
    [room.userBId, room.userB.displayName ?? room.userB.email ?? "B"],
  ]);
  return NextResponse.json({
    room: {
      id: room.id,
      pool: room.pool,
      status: room.status,
      startedAt: room.startedAt,
      endsAt: room.endsAt,
      endedAt: room.endedAt,
      endReason: room.endReason,
      decisionA: room.decisionA,
      decisionB: room.decisionB,
      userA: room.userA,
      userB: room.userB,
      calls: room.calls,
    },
    messages: room.messages.map((m) => toAdminDTO(m, m.senderId ? (names.get(m.senderId) ?? null) : null)),
  });
}
