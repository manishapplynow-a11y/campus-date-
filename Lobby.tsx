"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Pool } from "@prisma/client";
import type { QueueCounts } from "@/lib/socket-events";
import { COMPATIBLE_POOL, POOLS, POOL_META } from "@/lib/constants";

export function Lobby({ name, emoji, pool }: { name: string; emoji: string; pool: Pool }) {
  const router = useRouter();
  const [counts, setCounts] = useState<QueueCounts | null>(null);
  const [searching, setSearching] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [maintenance, setMaintenance] = useState(false);
  const [matchedAnim, setMatchedAnim] = useState(false);
  const searchingRef = useRef(false);
  const matchedRef = useRef(false);
  searchingRef.current = searching;

  const goMatch = useCallback(
    (roomId: string) => {
      if (matchedRef.current) return;
      matchedRef.current = true;
      setSearching(false);
      setMatchedAnim(true);
      setTimeout(() => router.push(`/chat/${roomId}`), 900);
    },
    [router],
  );

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/lobby/poll", { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) throw new Error();
        const d = await res.json();
        if (!alive) return;
        setConnected(true);
        setCounts(d.counts);
        setMaintenance(!!d.maintenance);
        if (d.activeRoomId) {
          goMatch(d.activeRoomId);
          return;
        }
        // If user is searching, keep trying to pair them every tick
        if (searchingRef.current && !d.maintenance) {
          const jr = await fetch("/api/lobby/queue", { method: "POST" });
          const jd = await jr.json().catch(() => ({}));
          if (alive && jr.ok && jd.status === "matched" && jd.roomId) {
            goMatch(jd.roomId);
            return;
          }
          if (alive && !jr.ok) {
            setError(jd.error ?? "");
            setSearching(false);
          }
        } else {
          setSearching(!!d.searching);
        }
      } catch {
        if (alive) setConnected(false);
      }
    };

    poll();
    const t = setInterval(poll, 1800);
    const onUnload = () => {
      if (searchingRef.current && !matchedRef.current) {
        fetch("/api/lobby/queue", { method: "DELETE", keepalive: true }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("beforeunload", onUnload);
      if (searchingRef.current && !matchedRef.current) {
        fetch("/api/lobby/queue", { method: "DELETE", keepalive: true }).catch(() => {});
      }
    };
  }, [goMatch]);

  async function start() {
    setError("");
    setSearching(true);
    try {
      const res = await fetch("/api/lobby/queue", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSearching(false);
        setError(data.error ?? "Couldn't join queue.");
        return;
      }
      if (data.status === "matched" && data.roomId) {
        goMatch(data.roomId);
      }
    } catch {
      setSearching(false);
      setError("Network error.");
    }
  }

  async function stop() {
    setSearching(false);
    await fetch("/api/lobby/queue", { method: "DELETE" }).catch(() => {});
  }

  const target = COMPATIBLE_POOL[pool];

  if (matchedAnim)
    return (
      <div className="grid min-h-[60vh] place-items-center text-center animate-fade-up">
        <div>
          <div className="text-7xl animate-heartbeat">💘</div>
          <h2 className="mt-4 text-3xl font-extrabold text-gradient">It&apos;s a match!</h2>
          <p className="mt-1 text-ink-muted">Your 5-minute blind chat is starting…</p>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <div className="glass flex items-center justify-between rounded-3xl p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender-soft text-2xl">{emoji}</div>
          <div>
            <div className="font-bold">Hey, {name}!</div>
            <div className="text-xs text-ink-muted">🔒 {POOL_META[pool].label} · matches with {POOL_META[target].label}</div>
          </div>
        </div>
        <span className={`h-2.5 w-2.5 rounded-full ${connected ? "bg-emerald-500 animate-pulse-soft" : "bg-zinc-400"}`} title={connected ? "Connected" : "Connecting"} />
      </div>

      <div className="glass relative mt-4 overflow-hidden rounded-[2rem] p-8 text-center">
        {searching && (
          <>
            <span className="absolute left-1/2 top-24 h-40 w-40 -translate-x-1/2 animate-ping rounded-full bg-primary/20" />
            <span className="absolute left-1/2 top-24 h-40 w-40 -translate-x-1/2 animate-pulse rounded-full bg-primary/10 [animation-delay:.4s]" />
          </>
        )}
        <div className="relative">
          <div className={`mx-auto grid h-28 w-28 place-items-center rounded-full bg-brand text-5xl text-white shadow-glow ${searching ? "animate-heartbeat" : ""}`}>
            {searching ? "🔍" : "♥"}
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight sm:text-3xl">{searching ? "Looking for your match…" : "Ready to meet someone?"}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {searching ? "Hang tight — we'll connect you the moment someone compatible is online." : "5 minutes. No photos. Just conversation."}
          </p>

          {maintenance ? (
            <p className="mt-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm">🛠️ Maintenance mode is on. Matching is paused.</p>
          ) : searching ? (
            <button onClick={stop} className="btn-ghost mt-6">Cancel search</button>
          ) : (
            <button disabled={!connected} onClick={start} className="btn-primary mt-6 w-full text-lg disabled:opacity-60 sm:w-auto sm:px-12">
              Start matching ♥
            </button>
          )}
          {error && <p className="mt-4 text-sm text-rose-500">{error}</p>}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <Stat label="Online now" value={counts?.online} />
        <Stat label="Searching" value={counts?.searching} />
        <Stat label="In your pool" value={counts?.onlineByPool?.[pool]} />
      </div>

      <div className="glass mt-4 rounded-3xl p-4">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">Live queue by pool</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {POOLS.map((p) => (
            <div key={p} className={`rounded-2xl border p-3 text-center ${p === pool ? "border-primary bg-surface-solid" : "border-line"}`}>
              <div className="text-xl">{POOL_META[p].emoji}</div>
              <div className="text-xs font-semibold">{POOL_META[p].short}</div>
              <div className="text-lg font-extrabold">{counts?.byPool?.[p] ?? "–"}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="glass rounded-2xl p-3">
      <div className="text-2xl font-extrabold text-gradient">{value ?? "–"}</div>
      <div className="text-xs text-ink-muted">{label}</div>
    </div>
  );
}
