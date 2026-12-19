import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";

/** ICE servers for WebRTC. Public STUN by default; optional TURN from env (recommended for mobile data). */
export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const stun = (process.env.NEXT_PUBLIC_ICE_SERVERS || "stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const iceServers: RTCIceServerLike[] = [{ urls: stun }];
  if (process.env.TURN_URL) {
    iceServers.push({
      urls: process.env.TURN_URL.split(",").map((s) => s.trim()),
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }
  return NextResponse.json({ iceServers });
}

type RTCIceServerLike = { urls: string[]; username?: string; credential?: string };
