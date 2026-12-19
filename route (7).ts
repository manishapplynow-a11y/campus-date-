import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";

export const runtime = "nodejs";

/** Streams a voice note ONLY to the two room participants or an admin. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const msg = await prisma.message.findUnique({
    where: { id },
    select: { type: true, audioMime: true, audioData: true, room: { select: { userAId: true, userBId: true } } },
  });
  if (!msg || msg.type !== "VOICE" || !msg.audioData) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const u = auth.user;
  const allowed = u.role === "ADMIN" || msg.room.userAId === u.id || msg.room.userBId === u.id;
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const bytes = new Uint8Array(msg.audioData);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": msg.audioMime ?? "audio/webm",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
