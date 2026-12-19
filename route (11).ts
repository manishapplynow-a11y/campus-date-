import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";
import { endRoom } from "@/lib/engine";

export async function POST(_req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const room = await prisma.chatRoom.findUnique({ where: { id: roomId }, select: { userAId: true, userBId: true, status: true } });
  if (!room || (room.userAId !== auth.user.id && room.userBId !== auth.user.id)) {
    return NextResponse.json({ error: "Not in this room." }, { status: 404 });
  }
  await endRoom(roomId, room.status === "MATCHED" ? "UNMATCHED" : "SKIPPED", auth.user.id);
  return NextResponse.json({ ok: true });
}
