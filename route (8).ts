import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { getRoomState } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const signalsAfter = new URL(req.url).searchParams.get("signalsAfter") ?? undefined;
  const res = await getRoomState(roomId, auth.user.id, signalsAfter);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 404 });
  return NextResponse.json(res);
}
