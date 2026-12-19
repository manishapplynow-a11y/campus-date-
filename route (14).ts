import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { blockInRoom } from "@/lib/engine";

export async function POST(_req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const res = await blockInRoom(roomId, auth.user.id);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
