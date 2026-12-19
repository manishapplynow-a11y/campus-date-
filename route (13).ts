import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { acceptCall, endCallSession, requestCall, sendRtcSignal } from "@/lib/engine";
import { prisma } from "@/lib/prisma";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), type: z.enum(["AUDIO", "VIDEO"]) }),
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("decline") }),
  z.object({ action: z.literal("end") }),
  z.object({ action: z.literal("signal"), kind: z.enum(["offer", "answer", "ice"]), payload: z.unknown() }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ roomId: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const { roomId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid call request." }, { status: 400 });
  const uid = auth.user.id;
  const b = parsed.data;

  if (b.action === "request") {
    const res = await requestCall(roomId, uid, b.type);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(res);
  }
  if (b.action === "accept") {
    const res = await acceptCall(roomId, uid);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(res);
  }
  if (b.action === "decline") {
    const c = await prisma.callSession.findUnique({ where: { roomId } });
    if (c && c.toId === uid) await endCallSession(roomId, "declined");
    return NextResponse.json({ ok: true });
  }
  if (b.action === "end") {
    const c = await prisma.callSession.findUnique({ where: { roomId } });
    if (c && (c.fromId === uid || c.toId === uid)) await endCallSession(roomId, "hangup");
    return NextResponse.json({ ok: true });
  }
  const res = await sendRtcSignal(roomId, uid, b.kind, b.payload);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 403 });
  return NextResponse.json(res);
}
