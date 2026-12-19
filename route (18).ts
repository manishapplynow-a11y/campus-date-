import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { joinQueueAndMatch, leaveQueue } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const res = await joinQueueAndMatch(auth.user.id);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}

export async function DELETE() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  await leaveQueue(auth.user.id);
  return NextResponse.json({ ok: true });
}
