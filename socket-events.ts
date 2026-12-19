import type { Pool, Decision, CallType, MessageType, BlockReason, RoomEndReason } from "@prisma/client";
import type { PublicProfile, BlindProfile } from "./privacy";

/** Shared Socket.io event names (client + server). */
export const SOCKET_EVENTS = {
  PING: "sys:ping",
  PRESENCE_COUNT: "presence:count",
  QUEUE_COUNTS: "queue:counts",
  QUEUE_JOIN: "queue:join",
  QUEUE_LEAVE: "queue:leave",
  QUEUE_STATUS: "queue:status",
  MATCH_FOUND: "match:found",
  ROOM_STATE: "room:state",
  ROOM_SYNC: "room:sync",
  ROOM_DECIDE: "room:decide",
  ROOM_DECISION: "room:decision",
  ROOM_PARTNER_DECIDED: "room:partner-decided",
  ROOM_MATCHED: "room:matched",
  ROOM_LEAVE: "room:leave",
  ROOM_BLOCK: "room:block",
  ROOM_ENDED: "room:ended",
  ROOM_PARTNER_PRESENCE: "room:partner-presence",
  BLOCK_REASON: "block:reason",
  CHAT_JOIN: "chat:join",
  CHAT_SEND: "chat:send",
  CHAT_MESSAGE: "chat:message",
  CHAT_TYPING: "chat:typing",
  CALL_REQUEST: "call:request",
  CALL_INCOMING: "call:incoming",
  CALL_ACCEPT: "call:accept",
  CALL_ACCEPTED: "call:accepted",
  CALL_DECLINE: "call:decline",
  CALL_DECLINED: "call:declined",
  CALL_END: "call:end",
  CALL_ENDED: "call:ended",
  RTC_OFFER: "webrtc:offer",
  RTC_ANSWER: "webrtc:answer",
  RTC_ICE: "webrtc:ice-candidate",
  SITE_MAINTENANCE: "site:maintenance",
  ACCOUNT_STATUS: "account:status",
  ADMIN_SUBSCRIBE: "admin:subscribe",
  ADMIN_LIVE: "admin:live",
  ADMIN_LOG: "admin:log",
  ADMIN_MESSAGE: "admin:message",
} as const;

export type PresenceCountPayload = { online: number };

export type QueueCounts = {
  online: number;
  searching: number;
  byPool: Record<Pool, number>; // searching per pool
  onlineByPool: Record<Pool, number>;
};

export type ChatMessageDTO = {
  id: string;
  roomId: string;
  type: MessageType;
  text: string | null;
  audioUrl: string | null;
  audioDurationMs: number | null;
  createdAt: string;
  mine: boolean;
  system: boolean;
};

export type CallInfo = { type: CallType; state: "ringing" | "active"; fromMe: boolean } | null;

export type RoomSnapshot = {
  roomId: string;
  kind: "blind" | "matched";
  status: "ACTIVE" | "DECIDING" | "MATCHED";
  endsAt: number; // epoch ms (server clock)
  serverNow: number; // epoch ms (server clock) — client computes offset
  decisionDeadline: number | null;
  myDecision: Decision | null;
  partner: PublicProfile | BlindProfile;
  partnerOnline: boolean;
  messages: ChatMessageDTO[];
  call: CallInfo;
};

export type RoomEndedPayload = { roomId: string; reason: RoomEndReason; byMe: boolean };
export type AckResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };
export type Ack<T = object> = (res: AckResult<T>) => void;

export type BlockReasonPayload = { blockId: string; reason: BlockReason; note?: string };

export type ActivityEntry = {
  id: string;
  kind: string;
  message: string;
  createdAt: string;
  userId?: string | null;
  roomId?: string | null;
};

export type AdminLiveRoom = {
  id: string;
  pool: Pool;
  status: "ACTIVE" | "DECIDING";
  startedAt: number;
  endsAt: number;
  a: { id: string; name: string };
  b: { id: string; name: string };
  call: { type: CallType; state: "ringing" | "active" } | null;
};

export type AdminLiveSnapshot = QueueCounts & {
  serverNow: number;
  maintenance: boolean;
  rooms: AdminLiveRoom[];
  activeCalls: { audio: number; video: number; list: { roomId: string; type: CallType; state: string; matched: boolean }[] };
};

export type AdminMessageDTO = Omit<ChatMessageDTO, "mine"> & { senderId: string | null; senderName: string | null };
