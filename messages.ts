import type { Message } from "@prisma/client";
import type { AdminMessageDTO, ChatMessageDTO } from "./socket-events";

export function toChatDTO(m: Message, viewerId: string): ChatMessageDTO {
  return {
    id: m.id,
    roomId: m.roomId,
    type: m.type,
    text: m.text,
    audioUrl: m.audioUrl,
    audioDurationMs: m.audioDurationMs,
    createdAt: m.createdAt.toISOString(),
    mine: m.senderId === viewerId,
    system: m.type === "SYSTEM",
  };
}

export function toAdminDTO(m: Message, senderName: string | null): AdminMessageDTO {
  return {
    id: m.id,
    roomId: m.roomId,
    type: m.type,
    text: m.text,
    audioUrl: m.audioUrl,
    audioDurationMs: m.audioDurationMs,
    createdAt: m.createdAt.toISOString(),
    system: m.type === "SYSTEM",
    senderId: m.senderId,
    senderName,
  };
}
