import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { setBlockReason } from "@/lib/engine";

const Body = z.object({
  reason: z.enum(["CREEPY", "SPAM", "FAKE_PROFILE", "HARASSMENT", "OTHER"]),
  note: z.string().max(500).optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ blockId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { blockId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid reason." }, { status: 400 });
  const ok = await setBlockReason(blockId, auth.user.id, parsed.data.reason, parsed.data.note);
  if (!ok) return NextResponse.json({ error: "Block not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
