import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeTarget, requestOtp } from "@/lib/otp";
import { getMaintenanceMode } from "@/lib/settings";

const Body = z.object({ channel: z.enum(["EMAIL", "PHONE"]), target: z.string().min(3).max(254) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { channel } = parsed.data;
  const target = normalizeTarget(channel, parsed.data.target);
  if (!target)
    return NextResponse.json(
      { error: channel === "EMAIL" ? "Enter a valid email address." : "Enter a valid phone number with country code." },
      { status: 400 },
    );

  try {
    const res = await requestOtp(channel, target);
    if (!res.ok) return NextResponse.json({ error: res.error, retryAfterMs: res.retryAfterMs }, { status: 429 });
    return NextResponse.json({ ok: true, target, devCode: res.devCode, maintenance: await getMaintenanceMode() });
  } catch (err) {
    console.error("[otp] request failed", err);
    return NextResponse.json({ error: "Could not send code. Is the database running?" }, { status: 500 });
  }
}
