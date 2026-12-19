import { NextResponse } from "next/server";
import { z } from "zod";
import type { Pool } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth/session";
import { isUserOnline, kickUserSessions, leaveQueue } from "@/lib/engine";
import { audit } from "@/lib/admin";
import { BLOCK_FLAG_THRESHOLD, POOLS, POOL_META } from "@/lib/constants";
import { toOwnerAccount } from "@/lib/privacy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const nameSel = { select: { id: true, displayName: true, email: true, phone: true } } as const;
  const [blocksReceived, blocksMade, rooms, auditLogs, messageCount] = await Promise.all([
    prisma.block.findMany({ where: { blockedId: id }, orderBy: { createdAt: "desc" }, include: { blocker: nameSel } }),
    prisma.block.findMany({ where: { blockerId: id }, orderBy: { createdAt: "desc" }, include: { blocked: nameSel } }),
    prisma.chatRoom.findMany({
      where: { OR: [{ userAId: id }, { userBId: id }] },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { userA: nameSel, userB: nameSel, _count: { select: { messages: true } } },
    }),
    prisma.adminAuditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { actor: nameSel } }),
    prisma.message.count({ where: { senderId: id } }),
  ]);

  return NextResponse.json({
    user: { ...toOwnerAccount(user), statusNote: user.statusNote, lastSeenAt: user.lastSeenAt },
    online: isUserOnline(user.lastSeenAt),
    flagged: blocksReceived.length >= BLOCK_FLAG_THRESHOLD,
    messageCount,
    blocksReceived: blocksReceived.map((b) => ({ id: b.id, reason: b.reason, note: b.note, createdAt: b.createdAt, roomId: b.roomId, by: b.blocker })),
    blocksMade: blocksMade.map((b) => ({ id: b.id, reason: b.reason, note: b.note, createdAt: b.createdAt, roomId: b.roomId, target: b.blocked })),
    rooms: rooms.map((r) => ({
      id: r.id,
      status: r.status,
      pool: r.pool,
      createdAt: r.createdAt,
      endedAt: r.endedAt,
      endReason: r.endReason,
      messages: r._count.messages,
      partner: r.userAId === id ? r.userB : r.userA,
    })),
    audit: auditLogs.map((a) => ({ id: a.id, action: a.action, details: a.details, createdAt: a.createdAt, actor: a.actor?.displayName ?? a.actor?.email ?? "admin" })),
  });
}

const Patch = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]), note: z.string().max(300).optional() }),
  z.object({ action: z.literal("pool"), pool: z.enum(POOLS as [string, ...string[]]) }),
  z.object({ action: z.literal("role"), role: z.enum(["USER", "ADMIN"]) }),
]);

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const admin = auth.user;
  const { id } = await ctx.params;
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const name = target.displayName ?? target.email ?? target.phone ?? id;
  const body = parsed.data;

  if (body.action === "status") {
    if (target.id === admin.id) return NextResponse.json({ error: "You can't change your own status." }, { status: 400 });
    await prisma.user.update({ where: { id }, data: { status: body.status, statusNote: body.note || null } });
    if (body.status !== "ACTIVE") await kickUserSessions(id);
    const verb = body.status === "ACTIVE" ? "unbanned / reactivated" : body.status === "BANNED" ? "banned" : "suspended";
    await audit(admin.id, `USER_${body.status}`, `Admin ${verb} ${name}${body.note ? ` — "${body.note}"` : ""}`, id, { note: body.note ?? null });
  } else if (body.action === "pool") {
    const pool = body.pool as Pool;
    await prisma.user.update({ where: { id }, data: { pool, poolLocked: true, poolLockedAt: new Date() } });
    await leaveQueue(id);
    await audit(admin.id, "POOL_CHANGED", `Admin moved ${name} from ${target.pool ? POOL_META[target.pool].label : "none"} → ${POOL_META[pool].label}`, id, {
      from: target.pool,
      to: pool,
    });
  } else {
    if (target.id === admin.id) return NextResponse.json({ error: "You can't change your own role." }, { status: 400 });
    await prisma.user.update({ where: { id }, data: { role: body.role } });
    await audit(admin.id, "ROLE_CHANGED", `Admin set ${name}'s role to ${body.role}`, id, { role: body.role });
  }
  return NextResponse.json({ ok: true });
}
