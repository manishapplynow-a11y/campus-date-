import type { User } from "@prisma/client";

/**
 * PRIVACY BOUNDARY.
 * Everything that leaves the server about ANOTHER user must go through toPublicProfile().
 * Email, phone, birth year, ids, status, role and pool are never included.
 */
export type PublicProfile = { displayName: string; avatarEmoji: string; bio: string | null };

export function toPublicProfile(u: Pick<User, "displayName" | "avatarEmoji" | "bio">): PublicProfile {
  return {
    displayName: u.displayName ?? "Someone",
    avatarEmoji: u.avatarEmoji ?? "💖",
    bio: u.bio ?? null,
  };
}

/** Anonymous identity shown during the 5-minute blind round. */
export type BlindProfile = { displayName: string; avatarEmoji: string; bio: null; blind: true };
export const BLIND_PROFILE: BlindProfile = { displayName: "Mystery Stranger", avatarEmoji: "🎭", bio: null, blind: true };

/** Full account view — ONLY for the account owner or an admin. */
export function toOwnerAccount(u: User) {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    role: u.role,
    status: u.status,
    displayName: u.displayName,
    avatarEmoji: u.avatarEmoji,
    bio: u.bio,
    birthYear: u.birthYear,
    pool: u.pool,
    poolLocked: u.poolLocked,
    poolLockedAt: u.poolLockedAt,
    onboardedAt: u.onboardedAt,
    createdAt: u.createdAt,
  };
}
export type OwnerAccount = ReturnType<typeof toOwnerAccount>;
