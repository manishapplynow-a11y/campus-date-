import { NextResponse } from "next/server";
import { getQueueCounts } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const counts = await getQueueCounts();
    return NextResponse.json({ online: counts.online, searching: counts.searching });
  } catch {
    return NextResponse.json({ online: 0, searching: 0 });
  }
}
