import Link from "next/link";
import { LiveOnline } from "@/components/LiveOnline";

const steps = [
  { icon: "🎲", title: "Get matched", text: "Instantly paired with someone online in your pool." },
  { icon: "⏳", title: "5-minute blind chat", text: "No photos. Just vibes, icebreakers & voice notes." },
  { icon: "💞", title: "Both decide", text: "Keep Talking or Pass. Only mutual yes unlocks a match." },
];

const pools = [
  { emoji: "👦💗👧", label: "Boy seeking Girl" },
  { emoji: "👧💗👦", label: "Girl seeking Boy" },
  { emoji: "👩‍❤️‍👩", label: "Lesbian" },
  { emoji: "👨‍❤️‍👨", label: "Gay" },
];

export default function HomePage() {
  return (
    <div className="flex flex-col gap-16 pt-8 sm:pt-14">
      {/* Hero */}
      <section className="relative flex flex-col items-center text-center animate-fade-up">
        <span className="pointer-events-none absolute -left-2 top-4 text-4xl animate-float sm:left-10">💌</span>
        <span className="pointer-events-none absolute -right-2 top-24 text-4xl animate-float [animation-delay:1.5s] sm:right-12">
          ✨
        </span>

        <LiveOnline />
        <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
          Meet a stranger. <br className="hidden sm:block" />
          <span className="text-gradient">Fall for a vibe.</span>
        </h1>
        <p className="mt-5 max-w-xl text-base text-ink-muted sm:text-lg">
          Real-time blind chats with new people. Five minutes on the clock — then you both decide if
          it&apos;s a match.
        </p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/signup" className="btn-primary text-base">
            Start matching ♥
          </Link>
          <a href="#how" className="btn-ghost text-base">
            How it works
          </a>
        </div>
        <p className="mt-4 text-xs text-ink-muted">18+ only · Your email & phone are never shown to anyone.</p>
      </section>

      {/* How it works */}
      <section id="how" className="grid gap-4 sm:grid-cols-3">
        {steps.map((s, i) => (
          <div
            key={s.title}
            className="glass rounded-3xl p-6 shadow-sm transition-transform hover:-translate-y-1 animate-fade-up"
            style={{ animationDelay: `${0.1 + i * 0.1}s` }}
          >
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender-soft text-2xl">{s.icon}</div>
            <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
            <p className="mt-1 text-sm text-ink-muted">{s.text}</p>
          </div>
        ))}
      </section>

      {/* Pools preview */}
      <section className="glass rounded-[2rem] p-6 sm:p-10">
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Four pools. <span className="text-gradient">Zero guesswork.</span>
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Pick your pool once when you sign up — it&apos;s locked so everyone matches with exactly who
          they&apos;re looking for.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {pools.map((p) => (
            <div
              key={p.label}
              className="rounded-2xl border border-line bg-surface-solid p-4 text-center shadow-sm transition-all hover:-translate-y-1 hover:shadow-glow"
            >
              <div className="text-3xl">{p.emoji}</div>
              <div className="mt-2 text-sm font-semibold">{p.label}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
