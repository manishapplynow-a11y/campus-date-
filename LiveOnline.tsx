"use client";

import { useEffect, useState } from "react";

/** Live "N online now" pill (serverless-safe polling). */
export function LiveOnline() {
  const [online, setOnline] = useState<number | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/presence", { cache: "no-store" });
        if (!res.ok) return;
        const d = await res.json();
        if (alive) {
          setOnline(d.online ?? 0);
          setOk(true);
        }
      } catch {
        if (alive) setOk(false);
      }
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <span className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold">
      <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-emerald-500 animate-pulse-soft" : "bg-zinc-400"}`} />
      {ok && online !== null ? `${online} online now` : "Connecting…"}
    </span>
  );
}
