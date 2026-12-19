import type { Pool, BlockReason } from "@prisma/client";

export const POOLS: Pool[] = ["BOY_SEEKING_GIRL", "GIRL_SEEKING_BOY", "LESBIAN", "GAY"];

/** STRICT pool compatibility. Never loosen this. */
export const COMPATIBLE_POOL: Record<Pool, Pool> = {
  BOY_SEEKING_GIRL: "GIRL_SEEKING_BOY",
  GIRL_SEEKING_BOY: "BOY_SEEKING_GIRL",
  LESBIAN: "LESBIAN",
  GAY: "GAY",
};

export const POOL_META: Record<Pool, { label: string; short: string; emoji: string; desc: string; color: string }> = {
  BOY_SEEKING_GIRL: {
    label: "Boy seeking Girl",
    short: "B→G",
    emoji: "👦💗👧",
    desc: "You're a guy looking to meet girls.",
    color: "from-sky-400 to-rose-400",
  },
  GIRL_SEEKING_BOY: {
    label: "Girl seeking Boy",
    short: "G→B",
    emoji: "👧💗👦",
    desc: "You're a girl looking to meet guys.",
    color: "from-rose-400 to-sky-400",
  },
  LESBIAN: {
    label: "Lesbian",
    short: "W♥W",
    emoji: "👩‍❤️‍👩",
    desc: "You're a woman looking to meet women.",
    color: "from-fuchsia-400 to-orange-300",
  },
  GAY: {
    label: "Gay",
    short: "M♥M",
    emoji: "👨‍❤️‍👨",
    desc: "You're a man looking to meet men.",
    color: "from-violet-400 to-emerald-300",
  },
};

// 5:00 by default. ROOM_DURATION_SECONDS exists ONLY so the 0:00 gate can be tested quickly in development.
export const ROOM_DURATION_MS = (Number(process.env.ROOM_DURATION_SECONDS) || 300) * 1000;
export const DECISION_WINDOW_MS = 30 * 1000;
export const DISCONNECT_GRACE_MS = 12 * 1000;
export const BLOCK_FLAG_THRESHOLD = 3;
export const MAX_TEXT_LENGTH = 1000;
export const MAX_VOICE_BYTES = 1.5 * 1024 * 1024; // 1.5MB — safe for Vercel serverless & Postgres storage
export const MAX_VOICE_MS = 60 * 1000;
export const ONLINE_WINDOW_MS = 25 * 1000;
export const QUEUE_WINDOW_MS = 20 * 1000;
export const TYPING_TTL_MS = 4 * 1000;
export const CALL_RING_MS = 30 * 1000;

export const BLOCK_REASONS: { value: BlockReason; label: string; emoji: string }[] = [
  { value: "CREEPY", label: "Creepy", emoji: "😬" },
  { value: "SPAM", label: "Spam", emoji: "📢" },
  { value: "FAKE_PROFILE", label: "Fake Profile", emoji: "🎭" },
  { value: "HARASSMENT", label: "Harassment", emoji: "🚫" },
  { value: "OTHER", label: "Other", emoji: "✋" },
];

export const AVATAR_EMOJIS = ["💖", "🌸", "🦋", "🌙", "🔥", "🍓", "🐱", "🦊", "🐼", "🌈", "⚡", "🎧", "🌻", "🍒", "😎", "✨"];

export const ICEBREAKERS = [
  "What's the best thing that happened to you this week? ✨",
  "Coffee, tea, or energy drinks? Defend your answer ☕",
  "If you could teleport anywhere right now, where would you go? 🌍",
  "What song have you had on repeat lately? 🎧",
  "Pineapple on pizza — yes or absolutely not? 🍍",
  "What's a hobby you'd love to get into? 🎨",
  "Night owl or early bird? 🦉",
  "What's your go-to comfort movie or show? 🍿",
  "Describe your perfect weekend in 3 emojis 😄",
  "What's the most spontaneous thing you've ever done? 🎢",
  "Dogs or cats? Choose wisely 🐶🐱",
  "What's a small thing that instantly makes your day better? 🌞",
];

export const MIN_AGE = 18;
