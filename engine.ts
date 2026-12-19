import "server-only";
import type { BlockReason, CallType, Decision, Pool, RoomEndReason } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  BLOCK_FLAG_THRESHOLD,
  CALL_RING_MS,
  COMPATIBLE_POOL,
  DECISION_WINDOW_MS,
  MAX_TEXT_LENGTH,
  ONLINE_WINDOW_MS,
  POOLS,
  POOL_META,
  QUEUE_WINDOW_MS,
  ROOM_DURATION_MS,
  TYPING_TTL_MS,
} from "@/lib/constants";
import { BLIND_PROFILE, toPublicProfile } from "@/lib/privacy";
import { toChatDTO } from "@/lib/messages";
import { getMaintenanceMode } from "@/lib/settings";
import type { ActivityEntry, AdminLiveSnapshot, CallInfo, QueueCounts, RoomSnapshot } from "@/lib/socket-events";

// ───────────────────────── Presence & Activity ─────────────────────────

export function isUserOnline(lastSeenAt: Date | null | undefined): boolean {
  return !!lastSeenAt && Date.now() - lastSeenAt.getTime() < ONLINE_WINDOW_MS;
}

export async function touchUser(uid: string) {
  await prisma.user.update({ where: { id: uid }, data: { lastSeenAt: new Date() } }).catch(() => {});
}

export async function logActivity(kind: string, message: string, meta: { userId?: string | null; roomId?: string | null } = {}) {
  await prisma.activityLog
    .create({ data: { kind, message, userId: meta.userId ?? null, roomId: meta.roomId ?? null } })
    .catch(() => {});
}

export async function getRecentLogs(limit = 200): Promise<ActivityEntry[]> {
  const rows = await prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: limit });
  return rows.reverse().map((r) => ({
    id: r.id,
    kind: r.kind,
    message: r.message,
    createdAt: r.createdAt.toISOString(),
    userId: r.userId,
    roomId: r.roomId,
  }));
}

async function nameOf(uid: string) {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { displayName: true } });
  return u?.displayName || `user_${uid.slice(-5)}`;
}

// ───────────────────────── Cleanup & Counts ─────────────────────────

function emptyPoolRecord(): Record<Pool, number> {
  return { BOY_SEEKING_GIRL: 0, GIRL_SEEKING_BOY: 0, LESBIAN: 0, GAY: 0 };
}

export async function cleanupStale() {
  const now = new Date();
  const queueCutoff = new Date(now.getTime() - QUEUE_WINDOW_MS);

  await prisma.queueEntry.deleteMany({ where: { lastSeenAt: { lt: queueCutoff } } }).catch(() => {});

  // Expire unanswered ringing calls
  const expiredCalls = await prisma.callSession.findMany({
    where: { state: "ringing", expiresAt: { lt: now } },
  });
  for (const c of expiredCalls) {
    const del = await prisma.callSession.deleteMany({ where: { roomId: c.roomId, state: "ringing", expiresAt: { lt: now } } });
    if (del.count) {
      await prisma.callLog
        .create({
          data: {
            roomId: c.roomId,
            type: c.type,
            requesterId: c.fromId,
            outcome: "MISSED",
            startedAt: c.startedAt,
            endedAt: now,
          },
        })
        .catch(() => {});
    }
  }
}

export async function getQueueCounts(): Promise<QueueCounts> {
  await cleanupStale();
  const onlineCutoff = new Date(Date.now() - ONLINE_WINDOW_MS);
  const [queueRows, onlineRows] = await Promise.all([
    prisma.queueEntry.groupBy({ by: ["pool"], _count: { _all: true } }),
    prisma.user.groupBy({
      by: ["pool"],
      where: { role: "USER", status: "ACTIVE", onboardedAt: { not: null }, pool: { not: null }, lastSeenAt: { gte: onlineCutoff } },
      _count: { _all: true },
    }),
  ]);

  const byPool = emptyPoolRecord();
  let searching = 0;
  for (const r of queueRows) {
    byPool[r.pool] = r._count._all;
    searching += r._count._all;
  }

  const onlineByPool = emptyPoolRecord();
  let online = 0;
  for (const r of onlineRows) {
    if (!r.pool) continue;
    onlineByPool[r.pool] = r._count._all;
    online += r._count._all;
  }

  return { online, searching, byPool, onlineByPool };
}

export async function getAdminLiveSnapshot(): Promise<AdminLiveSnapshot> {
  const [counts, maintenance, activeRooms, activeCallRows] = await Promise.all([
    getQueueCounts(),
    getMaintenanceMode(),
    prisma.chatRoom.findMany({
      where: { status: { in: ["ACTIVE", "DECIDING"] } },
      orderBy: { startedAt: "desc" },
      include: {
        userA: { select: { id: true, displayName: true } },
        userB: { select: { id: true, displayName: true } },
        callSession: true,
      },
    }),
    prisma.callSession.findMany({ include: { room: { select: { status: true } } } }),
  ]);

  const liveRooms = [];
  for (const r of activeRooms) {
    const advanced = await advanceRoomTimers(r.id);
    if (advanced?.status !== "ACTIVE" && advanced?.status !== "DECIDING") continue;
    liveRooms.push({
      id: r.id,
      pool: r.pool,
      status: advanced.status as "ACTIVE" | "DECIDING",
      startedAt: r.startedAt.getTime(),
      endsAt: r.endsAt.getTime(),
      a: { id: r.userA.id, name: r.userA.displayName || `user_${r.userA.id.slice(-5)}` },
      b: { id: r.userB.id, name: r.userB.displayName || `user_${r.userB.id.slice(-5)}` },
      call: r.callSession ? { type: r.callSession.type, state: r.callSession.state as "ringing" | "active" } : null,
    });
  }

  const audio = activeCallRows.filter((c) => c.state === "active" && c.type === "AUDIO").length;
  const video = activeCallRows.filter((c) => c.state === "active" && c.type === "VIDEO").length;

  return {
    ...counts,
    serverNow: Date.now(),
    maintenance,
    rooms: liveRooms,
    activeCalls: {
      audio,
      video,
      list: activeCallRows.map((c) => ({
        roomId: c.roomId,
        type: c.type,
        state: c.state,
        matched: c.room.status === "MATCHED",
      })),
    },
  };
}

// ───────────────────────── Server-authoritative Timers ─────────────────────────

/**
 * Transitions ACTIVE -> DECIDING at 0:00 and DECIDING -> ENDED (PASSED) after decision window.
 * Atomic conditional updates guarantee only one serverless instance performs each transition.
 */
export async function advanceRoomTimers(roomId: string) {
  const room = await prisma.chatRoom.findUnique({ where: { id: roomId } });
  if (!room) return null;
  const now = new Date();

  if (room.status === "ACTIVE" && now.getTime() >= room.endsAt.getTime()) {
    const deadline = new Date(room.endsAt.getTime() + DECISION_WINDOW_MS);
    await prisma.chatRoom.updateMany({
      where: { id: roomId, status: "ACTIVE" },
      data: { status: "DECIDING", decisionDeadline: deadline },
    });
    const refreshed = await prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (refreshed && refreshed.status === "DECIDING" && refreshed.decisionDeadline && now.getTime() >= refreshed.decisionDeadline.getTime()) {
      await endRoom(roomId, "PASSED");
      return prisma.chatRoom.findUnique({ where: { id: roomId } });
    }
    return refreshed;
  }

  if (room.status === "DECIDING" && room.decisionDeadline && now.getTime() >= room.decisionDeadline.getTime()) {
    await endRoom(roomId, "PASSED");
    return prisma.chatRoom.findUnique({ where: { id: roomId } });
  }

  return room;
}

export async function findActiveBlindRoomForUser(uid: string): Promise<string | null> {
  const candidates = await prisma.chatRoom.findMany({
    where: { status: { in: ["ACTIVE", "DECIDING"] }, OR: [{ userAId: uid }, { userBId: uid }] },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  for (const c of candidates) {
    const r = await advanceRoomTimers(c.id);
    if (r && (r.status === "ACTIVE" || r.status === "DECIDING")) return r.id;
  }
  return null;
}

// ───────────────────────── Blocks ─────────────────────────

export async function getBlockSet(uid: string): Promise<Set<string>> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: uid }, { blockedId: uid }] },
    select: { blockerId: true, blockedId: true },
  });
  const set = new Set<string>();
  for (const r of rows) set.add(r.blockerId === uid ? r.blockedId : r.blockerId);
  return set;
}

export async function blockInRoom(roomId: string, uid: string) {
  const room = await prisma.chatRoom.findUnique({
    where: { id: roomId },
    select: { id: true, userAId: true, userBId: true, status: true },
  });
  if (!room || (room.userAId !== uid && room.userBId !== uid)) {
    return { ok: false as const, error: "Not in this room." };
  }
  const target = room.userAId === uid ? room.userBId : room.userAId;
  const block = await prisma.block.upsert({
    where: { blockerId_blockedId: { blockerId: uid, blockedId: target } },
    create: { blockerId: uid, blockedId: target, reason: "OTHER", roomId },
    update: {},
  });
  await endRoom(roomId, "BLOCKED", uid);

  const [received, blockerName, targetName] = await Promise.all([
    prisma.block.count({ where: { blockedId: target } }),
    nameOf(uid),
    nameOf(target),
  ]);
  await logActivity("BLOCK", `${blockerName} permanently blocked ${targetName} (total received: ${received})`, {
    userId: target,
    roomId,
  });
  if (received >= BLOCK_FLAG_THRESHOLD && received % BLOCK_FLAG_THRESHOLD === 0) {
    await logActivity("FLAGGED", `🚩 ${targetName} reached ${received} permanent blocks — review in Admin`, { userId: target });
  }
  return { ok: true as const, blockId: block.id };
}

export async function setBlockReason(blockId: string, uid: string, reason: BlockReason, note?: string) {
  const res = await prisma.block.updateMany({
    where: { id: blockId, blockerId: uid },
    data: { reason, note: note?.slice(0, 500) || null },
  });
  if (res.count) await logActivity("BLOCK_REASON", `Block reason recorded: ${reason}`, { userId: uid });
  return res.count > 0;
}

// ───────────────────────── Strict 4-Pool Matchmaking ─────────────────────────

export async function joinQueueAndMatch(uid: string): Promise<{ ok: true; status: "searching" | "matched"; roomId?: string } | { ok: false; error: string }> {
  if (await getMaintenanceMode()) {
    return { ok: false, error: "Campus Date is under maintenance. Try again soon." };
  }
  await cleanupStale();

  const existingRoom = await findActiveBlindRoomForUser(uid);
  if (existingRoom) return { ok: true, status: "matched", roomId: existingRoom };

  const user = await prisma.user.findUnique({
    where: { id: uid },
    select: { id: true, pool: true, status: true, role: true, onboardedAt: true, displayName: true },
  });
  if (!user || user.status !== "ACTIVE") return { ok: false, error: "Your account can't join right now." };
  if (user.role === "ADMIN" && !user.pool) return { ok: false, error: "Admin accounts don't join the queue." };
  if (!user.pool || !user.onboardedAt) return { ok: false, error: "Finish onboarding first." };

  await touchUser(uid);

  const pool = user.pool;
  const targetPool = COMPATIBLE_POOL[pool];
  const blocked = await getBlockSet(uid);
  const freshCutoff = new Date(Date.now() - QUEUE_WINDOW_MS);

  // Put user in queue first (updated heartbeat)
  await prisma.queueEntry.upsert({
    where: { userId: uid },
    create: { userId: uid, pool, lastSeenAt: new Date() },
    update: { pool, lastSeenAt: new Date() },
  });

  // Look for oldest compatible candidate who isn't blocked (either direction) and isn't already in a room
  const candidates = await prisma.queueEntry.findMany({
    where: {
      pool: targetPool,
      userId: { not: uid },
      lastSeenAt: { gte: freshCutoff },
      user: { status: "ACTIVE", pool: targetPool, onboardedAt: { not: null } },
    },
    orderBy: { joinedAt: "asc" },
    take: 30,
    include: { user: { select: { id: true, displayName: true } } },
  });

  for (const cand of candidates) {
    if (blocked.has(cand.userId)) continue;
    const candRoom = await findActiveBlindRoomForUser(cand.userId);
    if (candRoom) {
      await prisma.queueEntry.deleteMany({ where: { userId: cand.userId } });
      continue;
    }

    // Atomically claim both queue entries inside a transaction so two users can't double-match
    const created = await prisma.$transaction(async (tx) => {
      const removed = await tx.queueEntry.deleteMany({
        where: { userId: { in: [uid, cand.userId] } },
      });
      if (removed.count < 2) return null;

      const startedAt = new Date();
      const endsAt = new Date(startedAt.getTime() + ROOM_DURATION_MS);
      return tx.chatRoom.create({
        data: { pool: cand.pool, userAId: cand.userId, userBId: uid, startedAt, endsAt },
      });
    });

    if (created) {
      await logActivity(
        "MATCH",
        `${cand.user.displayName || "user"} ↔ ${user.displayName || "user"} started a 5-min chat (${POOL_META[created.pool].short})`,
        { roomId: created.id },
      );
      return { ok: true, status: "matched", roomId: created.id };
    }
  }

  return { ok: true, status: "searching" };
}

export async function leaveQueue(uid: string) {
  await prisma.queueEntry.deleteMany({ where: { userId: uid } }).catch(() => {});
}

// ───────────────────────── Room Lifecycle ─────────────────────────

export async function endCallSession(roomId: string, reason: string) {
  const c = await prisma.callSession.findUnique({ where: { roomId } });
  if (!c) return false;
  await prisma.callSession.deleteMany({ where: { roomId } });
  await prisma.rtcSignal.deleteMany({ where: { roomId } });
  const outcome = c.connectedAt ? "COMPLETED" : reason === "declined" ? "DECLINED" : "MISSED";
  await prisma.callLog
    .create({
      data: {
        roomId,
        type: c.type,
        requesterId: c.fromId,
        outcome,
        startedAt: c.startedAt,
        connectedAt: c.connectedAt,
        endedAt: new Date(),
      },
    })
    .catch(() => {});
  if (c.connectedAt) {
    const secs = Math.round((Date.now() - c.connectedAt.getTime()) / 1000);
    await logActivity("CALL_ENDED", `${c.type} call ended after ${secs}s (${reason})`, { roomId });
  }
  return true;
}

export async function endRoom(roomId: string, reason: RoomEndReason, byUid?: string) {
  await endCallSession(roomId, "room-ended");
  const room = await prisma.chatRoom.findUnique({ where: { id: roomId } });
  if (!room || room.status === "ENDED") return false;

  const isMatched = room.status === "MATCHED";
  const finalReason: RoomEndReason =
    isMatched && reason !== "BLOCKED" && reason !== "ADMIN_FORCED" ? "UNMATCHED" : reason;

  await prisma.$transaction([
    prisma.chatRoom.update({
      where: { id: roomId },
      data: { status: "ENDED", endReason: finalReason, endedAt: new Date(), endedById: byUid ?? null },
    }),
    prisma.match.updateMany({ where: { roomId }, data: { active: false, endedAt: new Date() } }),
  ]);

  if (finalReason !== "BLOCKED") {
    await logActivity("ROOM_ENDED", `Room ended (${finalReason.toLowerCase()})`, { roomId, userId: byUid ?? null });
  }
  return true;
}

export async function decideInRoom(roomId: string, uid: string, choice: Decision) {
  const room = await advanceRoomTimers(roomId);
  if (!room || room.status !== "DECIDING" || (room.userAId !== uid && room.userBId !== uid)) {
    return { ok: false as const, error: "Decision window closed." };
  }

  const isA = room.userAId === uid;
  const field = isA ? "decisionA" : "decisionB";
  const currentMine = isA ? room.decisionA : room.decisionB;
  if (currentMine) return { ok: true as const, status: room.status };

  if (choice === "PASS") {
    await prisma.chatRoom.update({ where: { id: roomId }, data: { [field]: "PASS" } });
    await endRoom(roomId, "PASSED", uid);
    return { ok: true as const, status: "ENDED" as const };
  }

  const updated = await prisma.chatRoom.update({
    where: { id: roomId },
    data: { [field]: "KEEP_TALKING" },
  });

  if (updated.decisionA === "KEEP_TALKING" && updated.decisionB === "KEEP_TALKING") {
    const [ua, ub] = [updated.userAId, updated.userBId].sort();
    const conv = await prisma.chatRoom.updateMany({
      where: { id: roomId, status: "DECIDING" },
      data: { status: "MATCHED", decisionDeadline: null },
    });
    if (conv.count > 0) {
      await prisma.match.upsert({
        where: { userAId_userBId: { userAId: ua, userBId: ub } },
        create: { userAId: ua, userBId: ub, roomId },
        update: { roomId, active: true, endedAt: null },
      });
      await prisma.message.create({
        data: { roomId, type: "SYSTEM", text: "💞 It's a match! You both chose to keep talking." },
      });
      const [nameA, nameB] = await Promise.all([nameOf(updated.userAId), nameOf(updated.userBId)]);
      await logActivity("MATCHED", `${nameA} 💞 ${nameB} became a match`, { roomId });
    }
    return { ok: true as const, status: "MATCHED" as const };
  }

  return { ok: true as const, status: "DECIDING" as const };
}

export async function canSendInRoom(roomId: string, uid: string): Promise<boolean> {
  const room = await advanceRoomTimers(roomId);
  if (!room || (room.userAId !== uid && room.userBId !== uid)) return false;
  if (room.status === "ACTIVE") return true;
  if (room.status === "MATCHED") {
    const match = await prisma.match.findUnique({ where: { roomId }, select: { active: true } });
    return !!match?.active;
  }
  return false;
}

export async function sendTextMessage(roomId: string, uid: string, rawText: string) {
  const text = rawText.trim().slice(0, MAX_TEXT_LENGTH);
  if (!text) return { ok: false as const, error: "Empty message." };
  if (!(await canSendInRoom(roomId, uid))) return { ok: false as const, error: "This chat is closed." };

  // Lightweight DB rate limit: max 10 messages in 5s
  const recentCount = await prisma.message.count({
    where: { senderId: uid, createdAt: { gte: new Date(Date.now() - 5000) } },
  });
  if (recentCount > 10) return { ok: false as const, error: "Slow down a little 🙂" };

  // Clear typing flag when message sent
  const room = await prisma.chatRoom.findUnique({ where: { id: roomId }, select: { userAId: true } });
  const msg = await prisma.message.create({ data: { roomId, senderId: uid, type: "TEXT", text } });
  if (room) {
    await prisma.chatRoom.update({
      where: { id: roomId },
      data: room.userAId === uid ? { typingAUntil: null } : { typingBUntil: null },
    });
  }
  return { ok: true as const, message: toChatDTO(msg, uid) };
}

export async function setTyping(roomId: string, uid: string, typing: boolean) {
  const room = await prisma.chatRoom.findUnique({
    where: { id: roomId },
    select: { userAId: true, userBId: true, status: true },
  });
  if (!room || (room.userAId !== uid && room.userBId !== uid) || room.status === "ENDED") return;
  const until = typing ? new Date(Date.now() + TYPING_TTL_MS) : null;
  await prisma.chatRoom.update({
    where: { id: roomId },
    data: room.userAId === uid ? { typingAUntil: until } : { typingBUntil: until },
  });
}

// ───────────────────────── Room Snapshot ─────────────────────────

export async function getRoomState(roomId: string, uid: string, signalsAfter?: string) {
  await cleanupStale();
  const room = await advanceRoomTimers(roomId);
  if (!room || (room.userAId !== uid && room.userBId !== uid)) {
    return { ok: false as const, error: "Chat not available." };
  }
  await touchUser(uid);

  const isA = room.userAId === uid;
  const partnerId = isA ? room.userBId : room.userAId;
  const partnerTypingUntil = isA ? room.typingBUntil : room.typingAUntil;

  const [partnerUser, msgs, callRow, signals] = await Promise.all([
    prisma.user.findUnique({
      where: { id: partnerId },
      select: { displayName: true, avatarEmoji: true, bio: true, lastSeenAt: true },
    }),
    prisma.message.findMany({
      where: { roomId },
      orderBy: { createdAt: "asc" },
      take: 400,
    }),
    prisma.callSession.findUnique({ where: { roomId } }),
    prisma.rtcSignal.findMany({
      where: {
        roomId,
        toId: uid,
        ...(signalsAfter && !Number.isNaN(Date.parse(signalsAfter)) ? { createdAt: { gt: new Date(signalsAfter) } } : {}),
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
  ]);

  const call: CallInfo = callRow
    ? { type: callRow.type, state: callRow.state as "ringing" | "active", fromMe: callRow.fromId === uid }
    : null;

  if (room.status === "ENDED") {
    return {
      ok: true as const,
      ended: { roomId, reason: room.endReason ?? "DISCONNECTED", byMe: room.endedById === uid },
      snapshot: null,
      typing: false,
      signals: [],
    };
  }

  const blind = room.status === "ACTIVE" || room.status === "DECIDING";
  const snapshot: RoomSnapshot = {
    roomId: room.id,
    kind: blind ? "blind" : "matched",
    status: room.status,
    endsAt: room.endsAt.getTime(),
    serverNow: Date.now(),
    decisionDeadline: room.decisionDeadline?.getTime() ?? null,
    myDecision: isA ? room.decisionA : room.decisionB,
    partner: blind || !partnerUser ? BLIND_PROFILE : toPublicProfile(partnerUser),
    partnerOnline: isUserOnline(partnerUser?.lastSeenAt),
    messages: msgs.map((m) => toChatDTO(m, uid)),
    call,
  };

  return {
    ok: true as const,
    ended: null,
    snapshot,
    typing: !!partnerTypingUntil && partnerTypingUntil.getTime() > Date.now(),
    partnerDecided: blind ? !!(isA ? room.decisionB : room.decisionA) : false,
    signals: signals.map((s) => ({
      id: s.id,
      kind: s.kind as "offer" | "answer" | "ice",
      payload: s.payload,
      createdAt: s.createdAt.toISOString(),
    })),
  };
}

// ───────────────────────── Calls (Mutual Consent) ─────────────────────────

export async function kickUserSessions(uid: string) {
  await leaveQueue(uid);
  const activeRooms = await prisma.chatRoom.findMany({
    where: { status: { in: ["ACTIVE", "DECIDING"] }, OR: [{ userAId: uid }, { userBId: uid }] },
    select: { id: true },
  });
  for (const r of activeRooms) await endRoom(r.id, "ADMIN_FORCED");
  // End any active calls involving user in matched rooms too
  const activeCalls = await prisma.callSession.findMany({
    where: { OR: [{ fromId: uid }, { toId: uid }] },
    select: { roomId: true },
  });
  for (const c of activeCalls) await endCallSession(c.roomId, "account");
}

export async function requestCall(roomId: string, uid: string, type: CallType) {
  const room = await advanceRoomTimers(roomId);
  if (!room || (room.userAId !== uid && room.userBId !== uid)) return { ok: false as const, error: "Not in this room." };
  if (room.status !== "ACTIVE" && room.status !== "MATCHED") return { ok: false as const, error: "Chat is closing." };
  const existing = await prisma.callSession.findUnique({ where: { roomId } });
  if (existing) return { ok: false as const, error: "A call is already in progress." };

  const toId = room.userAId === uid ? room.userBId : room.userAId;
  const partner = await prisma.user.findUnique({ where: { id: toId }, select: { lastSeenAt: true } });
  if (!isUserOnline(partner?.lastSeenAt)) return { ok: false as const, error: "They're offline right now." };

  await prisma.rtcSignal.deleteMany({ where: { roomId } });
  await prisma.callSession.create({
    data: {
      roomId,
      type,
      fromId: uid,
      toId,
      state: "ringing",
      expiresAt: new Date(Date.now() + CALL_RING_MS),
    },
  });
  await logActivity("CALL_REQUEST", `${await nameOf(uid)} requested a ${type.toLowerCase()} call`, { roomId, userId: uid });
  return { ok: true as const };
}

export async function acceptCall(roomId: string, uid: string) {
  const res = await prisma.callSession.updateMany({
    where: { roomId, toId: uid, state: "ringing" },
    data: { state: "active", connectedAt: new Date() },
  });
  if (!res.count) return { ok: false as const, error: "No pending call." };
  const c = await prisma.callSession.findUnique({ where: { roomId } });
  if (c) await logActivity("CALL_STARTED", `${c.type} call connected`, { roomId });
  return { ok: true as const };
}

export async function sendRtcSignal(roomId: string, uid: string, kind: "offer" | "answer" | "ice", payload: unknown) {
  const c = await prisma.callSession.findUnique({ where: { roomId } });
  // STRICT: WebRTC signaling is blocked unless BOTH sides explicitly agreed.
  if (!c || c.state !== "active" || (c.fromId !== uid && c.toId !== uid)) {
    return { ok: false as const, error: "Call not active." };
  }
  const toId = c.fromId === uid ? c.toId : c.fromId;
  await prisma.rtcSignal.create({ data: { roomId, fromId: uid, toId, kind, payload: payload as object } });
  return { ok: true as const };
}
