import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/engine";
import { BLOCK_FLAG_THRESHOLD } from "@/lib/constants";

export async function audit(actorId: string, action: string, message: string, targetId?: string | null, details?: Prisma.InputJsonValue) {
  await prisma.adminAuditLog.create({ data: { actorId, targetId: targetId ?? null, action, details } }).catch(() => {});
  await logActivity("ADMIN", message, { userId: targetId ?? null });
}

/** ids of users with >= BLOCK_FLAG_THRESHOLD permanent blocks received */
export async function flaggedUserIds(): Promise<Map<string, number>> {
  const groups = await prisma.block.groupBy({
    by: ["blockedId"],
    _count: { _all: true },
  });
  const map = new Map<string, number>();
  for (const g of groups) if (g._count._all >= BLOCK_FLAG_THRESHOLD) map.set(g.blockedId, g._count._all);
  return map;
}
