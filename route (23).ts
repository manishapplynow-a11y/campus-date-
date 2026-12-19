import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizeTarget, verifyOtp } from "@/lib/otp";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth/jwt";
import { logActivity } from "@/lib/engine";

const Body = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
  target: z.string().min(3).max(254),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
  next: z.string().optional(),
});

function isAdminTarget(channel: "EMAIL" | "PHONE", target: string) {
  if (channel === "EMAIL") return !!process.env.ADMIN_EMAIL && target === process.env.ADMIN_EMAIL.trim().toLowerCase();
  const p = normalizeTarget("PHONE", process.env.ADMIN_PHONE ?? "");
  return !!p && p === target;
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { channel, code } = parsed.data;
  const target = normalizeTarget(channel, parsed.data.target);
  if (!target) return NextResponse.json({ error: "Invalid email/phone." }, { status: 400 });

  const result = await verifyOtp(target, code);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const where = channel === "EMAIL" ? { email: target } : { phone: target };
  const shouldBeAdmin = isAdminTarget(channel, target);
  let user = await prisma.user.findUnique({ where });
  const isNew = !user;
  if (!user) {
    user = await prisma.user.create({ data: { ...where, role: shouldBeAdmin ? "ADMIN" : "USER" } });
  } else if (shouldBeAdmin && user.role !== "ADMIN") {
    user = await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
  }

  if (user.status === "BANNED" && user.role !== "ADMIN")
    return NextResponse.json({ error: "This account has been banned." }, { status: 403 });

  await prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  await logActivity(isNew ? "SIGNUP" : "LOGIN", `${user.displayName ?? "New user"} ${isNew ? "signed up" : "logged in"} via ${channel.toLowerCase()}`, {
    userId: user.id,
  });

  const token = await signSession({ sub: user.id, role: user.role });
  let next = "/lobby";
  if (user.role === "ADMIN") next = "/admin";
  else if (!user.onboardedAt || !user.pool) next = "/onboarding";
  const requested = parsed.data.next;
  if (requested && requested.startsWith("/") && !requested.startsWith("//") && next === "/lobby") next = requested;

  const res = NextResponse.json({ ok: true, next, isNew });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}
