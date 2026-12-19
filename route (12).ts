import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { decideInRoom } from "@/lib/engine";

const Body = z.object({ choice: z.enum(["KEEP_TALKING", "PASS"]) });

export async function POST(req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid choice." }, { status: 400 });
  const res = await decideInRoom(roomId, auth.user.id, parsed.data.choice);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
