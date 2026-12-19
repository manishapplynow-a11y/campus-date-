import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getQueueCounts } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  let db: "up" | "down" = "down";
  let dbError: string | undefined;
  let online = 0;
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = "up";
    online = (await getQueueCounts()).online;
  } catch (e) {
    dbError = e instanceof Error ? e.message.split("\n").slice(-1)[0] : String(e);
  }

  return NextResponse.json({
    ok: true,
    app: "campus-date",
    mode: "vercel-serverless",
    env: process.env.NODE_ENV,
    online,
    db,
    ...(dbError ? { dbError } : {}),
    time: new Date().toISOString(),
  });
}
