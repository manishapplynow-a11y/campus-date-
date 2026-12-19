import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";
import { canSendInRoom } from "@/lib/engine";
import { MAX_VOICE_BYTES, MAX_VOICE_MS } from "@/lib/constants";

export const runtime = "nodejs";

/** Upload a voice note (multipart: roomId, durationMs, audio). Stored in Postgres for Vercel compatibility. */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const form = await req.formData().catch(() => null);
  const roomId = String(form?.get("roomId") ?? "");
  const durationMs = Math.min(Number(form?.get("durationMs") ?? 0) || 0, MAX_VOICE_MS + 2000);
  const file = form?.get("audio");
  if (!roomId || !(file instanceof Blob)) return NextResponse.json({ error: "Missing audio." }, { status: 400 });
  if (file.size === 0 || file.size > MAX_VOICE_BYTES) {
    return NextResponse.json({ error: "Voice note too large (max 1.5MB)." }, { status: 413 });
  }
  const mime = (file.type || "audio/webm").split(";")[0];
  if (!mime.startsWith("audio/")) return NextResponse.json({ error: "Only audio is allowed." }, { status: 415 });

  if (!(await canSendInRoom(roomId, auth.user.id))) {
    return NextResponse.json({ error: "This chat is closed." }, { status: 403 });
  }

  const audioData = Buffer.from(await file.arrayBuffer());
  const msg = await prisma.message.create({
    data: {
      roomId,
      senderId: auth.user.id,
      type: "VOICE",
      audioDurationMs: Math.round(durationMs),
      audioMime: mime,
      audioData,
    },
  });
  await prisma.message.update({ where: { id: msg.id }, data: { audioUrl: `/api/voice/${msg.id}` } });

  return NextResponse.json({ ok: true, id: msg.id });
}
