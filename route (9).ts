import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { setTyping } from "@/lib/engine";

export async function POST(req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  await setTyping(roomId, auth.user.id, !!body?.typing);
  return NextResponse.json({ ok: true });
}
