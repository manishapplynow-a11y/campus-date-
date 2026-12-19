import { createHash, randomInt } from "node:crypto";
import type { OtpChannel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendOtp } from "./senders";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Normalizes and validates an email or phone target. Returns null if invalid. */
export function normalizeTarget(channel: OtpChannel, raw: string): string | null {
  const v = (raw ?? "").trim();
  if (channel === "EMAIL") {
    const e = v.toLowerCase();
    return EMAIL_RE.test(e) && e.length <= 254 ? e : null;
  }
  // Phone → E.164-ish: keep leading +, digits only, 8–15 digits
  const digits = v.replace(/[^\d+]/g, "");
  const normalized = digits.startsWith("+") ? "+" + digits.slice(1).replace(/\+/g, "") : "+" + digits;
  const count = normalized.replace(/\D/g, "").length;
  return count >= 8 && count <= 15 ? normalized : null;
}

function hashCode(target: string, code: string) {
  return createHash("sha256")
    .update(`${target}:${code}:${process.env.JWT_SECRET ?? ""}`)
    .digest("hex");
}

export type RequestOtpResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: string; retryAfterMs?: number };

export async function requestOtp(channel: OtpChannel, target: string): Promise<RequestOtpResult> {
  const last = await prisma.otpCode.findFirst({ where: { target }, orderBy: { createdAt: "desc" } });
  if (last && Date.now() - last.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime());
    return { ok: false, error: "Please wait before requesting another code.", retryAfterMs };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Invalidate older unconsumed codes for this target
  await prisma.otpCode.updateMany({ where: { target, consumedAt: null }, data: { consumedAt: new Date() } });
  await prisma.otpCode.create({
    data: { channel, target, codeHash: hashCode(target, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
  });

  await sendOtp({ channel, target, code });

  const exposeDevCode =
    (process.env.OTP_PROVIDER ?? "console") === "console" &&
    (process.env.NODE_ENV !== "production" || process.env.EXPOSE_DEV_OTP === "true");
  return { ok: true, ...(exposeDevCode ? { devCode: code } : {}) };
}

export async function verifyOtp(target: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const otp = await prisma.otpCode.findFirst({
    where: { target, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) return { ok: false, error: "No active code. Request a new one." };
  if (otp.expiresAt.getTime() < Date.now()) return { ok: false, error: "Code expired. Request a new one." };
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, error: "Too many attempts. Request a new code." };

  if (otp.codeHash !== hashCode(target, code.trim())) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, error: "Incorrect code." };
  }
  await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return { ok: true };
}
