import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/session";
import { getRecentLogs } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json({ logs: await getRecentLogs(200) });
}
