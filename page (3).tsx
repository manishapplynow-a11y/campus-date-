import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth/session";
import { getMaintenanceMode } from "@/lib/settings";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { toPublicProfile } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export default async function MatchesPage() {
  const user = await requirePageUser();
  if (user.status !== "ACTIVE") return <MaintenanceScreen />;
  if (await getMaintenanceMode() && user.role !== "ADMIN") return <MaintenanceScreen />;

  const matches = await prisma.match.findMany({
    where: { active: true, OR: [{ userAId: user.id }, { userBId: user.id }] },
    orderBy: { createdAt: "desc" },
    include: {
      userA: { select: { displayName: true, avatarEmoji: true, bio: true } },
      userB: { select: { displayName: true, avatarEmoji: true, bio: true } },
    },
  });

  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Your matches 💞</h1>
      <p className="text-sm text-ink-muted">People you both chose to keep talking to.</p>
      <div className="mt-5 space-y-3">
        {matches.length === 0 && (
          <div className="glass rounded-3xl p-8 text-center">
            <div className="text-4xl">🌱</div>
            <p className="mt-2 text-sm text-ink-muted">No matches yet. Start a blind chat and choose <b>Keep Talking</b> at 0:00!</p>
            <Link href="/lobby" className="btn-primary mt-4">Find someone</Link>
          </div>
        )}
        {matches.map((m) => {
          const p = toPublicProfile(m.userAId === user.id ? m.userB : m.userA);
          return (
            <Link key={m.id} href={`/chat/${m.roomId}`} className="glass flex items-center gap-4 rounded-3xl p-4 transition hover:-translate-y-0.5 hover:shadow-glow">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-lavender-soft text-3xl">{p.avatarEmoji}</div>
              <div className="min-w-0 flex-1">
                <div className="font-bold">{p.displayName}</div>
                <div className="truncate text-sm text-ink-muted">{p.bio ?? "Tap to chat"}</div>
              </div>
              <span className="text-primary">→</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
