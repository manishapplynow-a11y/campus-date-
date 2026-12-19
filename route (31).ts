import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/session";
import { endRoom } from "@/lib/engine";
import { audit } from "@/lib/admin";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const ok = await endRoom(id, "ADMIN_FORCED", auth.user.id);
  if (!ok) return NextResponse.json({ error: "Room is not active." }, { status: 404 });
  await audit(auth.user.id, "ROOM_FORCE_ENDED", `Admin force-ended room ${id.slice(-6)}`, null, { roomId: id });
  return NextResponse.json({ ok: true });
}
