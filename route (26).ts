import { NextResponse } from "next/server";
import type { Prisma, Pool, AccountStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth/session";
import { isUserOnline } from "@/lib/engine";
import { flaggedUserIds } from "@/lib/admin";
import { POOLS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const filter = url.searchParams.get("filter") ?? "all";
  const pool = url.searchParams.get("pool");

  const flagged = await flaggedUserIds();
  const where: Prisma.UserWhereInput = {};
  if (q)
    where.OR = [
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { displayName: { contains: q, mode: "insensitive" } },
      { id: q },
    ];
  if (pool && POOLS.includes(pool as Pool)) where.pool = pool as Pool;
  if (filter === "flagged") where.id = { in: [...flagged.keys()] };
  else if (["ACTIVE", "SUSPENDED", "BANNED"].includes(filter)) where.status = filter as AccountStatus;
  else if (filter === "admins") where.role = "ADMIN";

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { _count: { select: { blocksReceived: true, blocksMade: true, roomsAsA: true, roomsAsB: true } } },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      displayName: u.displayName,
      avatarEmoji: u.avatarEmoji,
      role: u.role,
      status: u.status,
      pool: u.pool,
      createdAt: u.createdAt,
      lastSeenAt: u.lastSeenAt,
      blocksReceived: u._count.blocksReceived,
      blocksMade: u._count.blocksMade,
      rooms: u._count.roomsAsA + u._count.roomsAsB,
      flagged: flagged.has(u.id),
      online: isUserOnline(u.lastSeenAt),
    })),
  });
}
