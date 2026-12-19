import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth/session";
import { toOwnerAccount } from "@/lib/privacy";
import { AVATAR_EMOJIS } from "@/lib/constants";

/** Owner-only: full private account details of the signed-in user. */
export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  return NextResponse.json({ account: toOwnerAccount(auth.user) });
}

/** Owner can edit public profile fields. Pool is NOT editable here (locked). */
const Patch = z.object({
  displayName: z.string().trim().min(2).max(24).optional(),
  avatarEmoji: z.string().refine((v) => AVATAR_EMOJIS.includes(v), "Pick an avatar").optional(),
  bio: z.string().trim().max(280).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => null);
  if (body && typeof body === "object" && "pool" in body)
    return NextResponse.json({ error: "Your pool is locked. Only an admin can change it." }, { status: 403 });
  const parsed = Patch.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const user = await prisma.user.update({ where: { id: auth.user.id }, data: parsed.data });
  return NextResponse.json({ account: toOwnerAccount(user) });
}
