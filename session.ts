import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, verifySession } from "./jwt";

/** Reads the HTTP-only session cookie and loads the CURRENT user from the DB (role/status always fresh). */
export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  try {
    return await prisma.user.findUnique({ where: { id: session.sub } });
  } catch {
    return null;
  }
}

/** For pages: redirect to /login when signed out, /onboarding when not onboarded. */
export async function requirePageUser(opts: { allowUnonboarded?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!opts.allowUnonboarded && user.role !== "ADMIN" && (!user.onboardedAt || !user.pool)) redirect("/onboarding");
  return user;
}

export async function requirePageAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/lobby");
  return user;
}

type ApiAuth = { user: User; error?: undefined } | { user?: undefined; error: NextResponse };

/** For route handlers. Rejects suspended/banned users. */
export async function requireApiUser(): Promise<ApiAuth> {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  if (user.status !== "ACTIVE" && user.role !== "ADMIN")
    return { error: NextResponse.json({ error: `Account ${user.status.toLowerCase()}` }, { status: 403 }) };
  return { user };
}

export async function requireApiAdmin(): Promise<ApiAuth> {
  const res = await requireApiUser();
  if (res.error) return res;
  if (res.user.role !== "ADMIN") return { error: NextResponse.json({ error: "Admins only" }, { status: 403 }) };
  return res;
}
