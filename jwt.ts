import { SignJWT, jwtVerify } from "jose";

/** Edge/Node-safe JWT helpers (used by proxy, route handlers and the socket server). */
export const SESSION_COOKIE = "cd_session";

export type SessionRole = "USER" | "ADMIN";
export type SessionPayload = { sub: string; role: SessionRole };

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET is missing or too short (set it in .env)");
  return new TextEncoder().encode(s);
}

export function sessionMaxAgeSeconds() {
  const days = Number(process.env.JWT_EXPIRES_IN_DAYS ?? 30) || 30;
  return days * 24 * 60 * 60;
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAgeSeconds()}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const role = payload.role === "ADMIN" ? "ADMIN" : "USER";
    return { sub: payload.sub, role };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  const secure =
    process.env.NODE_ENV === "production" &&
    (process.env.VERCEL === "1" || (process.env.APP_URL ?? "").startsWith("https://"));
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: sessionMaxAgeSeconds(),
  };
}
