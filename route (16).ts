import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";
import { AVATAR_EMOJIS, MIN_AGE, POOLS, POOL_META } from "@/lib/constants";
import { logActivity } from "@/lib/engine";

const Body = z.object({
  pool: z.enum(POOLS as [string, ...string[]]),
  displayName: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(24, "Name must be 24 characters or less")
    .regex(/^[\p{L}\p{N} _.'-]+$/u, "Use letters, numbers and spaces only"),
  avatarEmoji: z.string().refine((v) => AVATAR_EMOJIS.includes(v), "Pick an avatar"),
  bio: z.string().trim().max(280).optional().default(""),
  birthYear: z.number().int(),
  confirm18: z.literal(true, { message: "You must confirm you are 18+" }),
});

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const user = auth.user;

  // LOCK: once a pool is chosen it can never be changed by the user.
  if (user.poolLocked || user.pool) {
    return NextResponse.json({ error: "Your pool is already locked. Only an admin can change it." }, { status: 403 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  const d = parsed.data;
  const age = new Date().getFullYear() - d.birthYear;
  if (age < MIN_AGE || age > 100) return NextResponse.json({ error: `You must be ${MIN_AGE}+ to use Campus Date.` }, { status: 400 });

  // Conditional update guards against double-submit races.
  const res = await prisma.user.updateMany({
    where: { id: user.id, poolLocked: false, pool: null },
    data: {
      pool: d.pool as (typeof POOLS)[number],
      poolLocked: true,
      poolLockedAt: new Date(),
      displayName: d.displayName,
      avatarEmoji: d.avatarEmoji,
      bio: d.bio || null,
      birthYear: d.birthYear,
      onboardedAt: new Date(),
    },
  });
  if (res.count === 0) return NextResponse.json({ error: "Your pool is already locked." }, { status: 403 });

  await logActivity("ONBOARDED", `${d.displayName} joined the ${POOL_META[d.pool as (typeof POOLS)[number]].label} pool`, {
    userId: user.id,
  });
  return NextResponse.json({ ok: true });
}
