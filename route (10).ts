import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { sendTextMessage } from "@/lib/engine";

const Body = z.object({ text: z.string().min(1).max(1000) });

export async function POST(req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Empty message." }, { status: 400 });
  const res = await sendTextMessage(roomId, auth.user.id, parsed.data.text);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
