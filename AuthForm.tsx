"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Channel = "EMAIL" | "PHONE";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [channel, setChannel] = useState<Channel>("EMAIL");
  const [value, setValue] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, target: value }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        if (data.retryAfterMs) setCooldown(Math.ceil(data.retryAfterMs / 1000));
        return;
      }
      setTarget(data.target);
      setDevCode(data.devCode ?? null);
      setCooldown(30);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, target, code, next: params.get("next") ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Verification failed.");
        return;
      }
      router.replace(data.next);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === "login";

  return (
    <div className="mx-auto mt-8 w-full max-w-md animate-fade-up sm:mt-14">
      <div className="glass rounded-[2rem] p-6 shadow-xl sm:p-8">
        <div className="text-center">
          <div className="bg-brand mx-auto grid h-14 w-14 place-items-center rounded-2xl text-2xl text-white shadow-glow animate-heartbeat">♥</div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{isLogin ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {target ? `Enter the 6-digit code sent to ${target}` : "No passwords. We'll send you a one-time code."}
          </p>
        </div>

        {!target ? (
          <form onSubmit={sendCode} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 rounded-full border border-line bg-bg-soft p-1 text-sm font-semibold">
              {(["EMAIL", "PHONE"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setChannel(c);
                    setValue("");
                    setError("");
                  }}
                  className={`rounded-full py-2 transition-all ${channel === c ? "bg-brand text-white shadow-md" : "text-ink-muted"}`}
                >
                  {c === "EMAIL" ? "✉️ Email" : "📱 Phone"}
                </button>
              ))}
            </div>
            <input
              autoFocus
              required
              type={channel === "EMAIL" ? "email" : "tel"}
              inputMode={channel === "EMAIL" ? "email" : "tel"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={channel === "EMAIL" ? "you@example.com" : "+91 98765 43210"}
              className="w-full rounded-2xl border border-line bg-surface-solid px-4 py-3.5 text-base outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            {error && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-300">{error}</p>}
            <button disabled={busy || !value} className="btn-primary w-full disabled:opacity-60">
              {busy ? "Sending…" : "Send code"}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-6 space-y-4">
            {devCode && (
              <div className="rounded-2xl border border-dashed border-lavender bg-lavender-soft px-4 py-3 text-center text-sm">
                🧪 Dev mode code: <button type="button" onClick={() => setCode(devCode)} className="font-mono text-lg font-extrabold tracking-widest underline">{devCode}</button>
                <div className="text-xs text-ink-muted">(also printed in the server terminal)</div>
              </div>
            )}
            <input
              autoFocus
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="••••••"
              className="w-full rounded-2xl border border-line bg-surface-solid px-4 py-3.5 text-center font-mono text-3xl tracking-[0.5em] outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            {error && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-300">{error}</p>}
            <button disabled={busy || code.length !== 6} className="btn-primary w-full disabled:opacity-60">
              {busy ? "Verifying…" : isLogin ? "Log in" : "Verify & continue"}
            </button>
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <button type="button" onClick={() => { setTarget(null); setCode(""); setError(""); setDevCode(null); }} className="hover:text-ink">← Change {channel === "EMAIL" ? "email" : "number"}</button>
              <button type="button" disabled={cooldown > 0 || busy} onClick={() => sendCode()} className="disabled:opacity-50 hover:text-ink">
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-ink-muted">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link href={isLogin ? "/signup" : "/login"} className="font-bold text-primary">
            {isLogin ? "Sign up" : "Log in"}
          </Link>
        </p>
        <p className="mt-3 text-center text-[11px] text-ink-muted">18+ only. Your email and phone are never shown to other users.</p>
      </div>
    </div>
  );
}
