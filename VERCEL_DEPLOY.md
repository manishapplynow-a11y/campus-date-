# Deploy Campus Date on Vercel (Public Launch Guide)

This folder (`campus-date-vercel`) is a **100% Vercel-native** version of **Campus Date**.

Because Vercel Serverless does **not** run persistent custom Socket.io servers or store files on local disk, this version runs all real-time features directly on **Next.js App Router API routes + PostgreSQL**:

| Feature | How it works on Vercel |
|---|---|
| Auth (Email/Phone OTP + HTTP-only JWT) | PostgreSQL `OtpCode` + `jose` JWT (`secure` cookies auto-enabled on Vercel HTTPS) |
| Strict 4-Pool Matchmaking & Lock | Atomic PostgreSQL `QueueEntry` matching transaction |
| Live Queue Counts & Online Presence | `QueueEntry` + `User.lastSeenAt` heartbeats |
| 5:00 Blind Chat Timer & 0:00 Gate | Server-authoritative `endsAt` & `decisionDeadline` in PostgreSQL |
| Text Chat, Typing, Icebreakers | PostgreSQL `Message` + typing timestamps (fast polling) |
| Voice Notes (max 1.5 MB) | Stored directly in PostgreSQL (`Message.audioData` bytes — no local disk!) |
| Mutual-Consent Audio / Video Calls | WebRTC P2P; signaling (`RtcSignal`) strictly blocked until both agree (`CallSession.state = "active"`) |
| Permanent Bidirectional Block + Reason | PostgreSQL `Block` table; 3+ blocks flags user in `/admin` (never auto-suspends) |
| Full `/admin` Control Center | Live stats, room monitor, transcript + voice viewer, Force End, Suspend/Ban/Unban, pool override, Maintenance Mode, Activity Log |

---

## Step 1: Create a Free PostgreSQL Database (2 minutes)

Pick either:
- **Neon** (recommended, free tier): https://neon.tech → Create Project → copy the **Connection string** (`postgresql://...`)
- **Supabase** (free tier): https://supabase.com → Project Settings → Database → Connection string (Transaction pooler or Session pooler)

> Vercel also has a built-in **Storage → Create Database → Neon** button that sets `DATABASE_URL` automatically!

---

## Step 2: Upload the Code to GitHub

1. Create a new repository on GitHub (e.g., `campus-date`).
2. Push this `campus-date-vercel` folder to it (without `node_modules` or `.env`).

*(Or deploy straight from your laptop with Vercel CLI — see Step 5.)*

---

## Step 3: Deploy on Vercel

1. Go to https://vercel.com/new and import your GitHub repo.
2. Vercel auto-detects `vercel.json` (`buildCommand: prisma generate && prisma migrate deploy && next build`).
3. Add these **Environment Variables** in Vercel → **Settings → Environment Variables**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Your Neon / Supabase PostgreSQL connection string |
| `JWT_SECRET` | Long random string (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`) |
| `ADMIN_EMAIL` | Your email (signing in with it gives you `/admin`) |
| `OTP_PROVIDER` | `console` (for testing) or `resend` / `twilio` (for real public launch) |
| `EXPOSE_DEV_OTP` | `true` **only** while preview-testing without Resend/Twilio (set `false` before public launch!) |
| `RESEND_API_KEY` | *(Optional, recommended for public launch)* From https://resend.com |
| `OTP_EMAIL_FROM` | *(Optional)* e.g. `Campus Date <noreply@yourdomain.com>` |

4. Click **Deploy**. Vercel runs Prisma migrations and builds the app automatically!

---

## Step 4: Seed Test Users (Optional)

Run this once from your laptop pointing at your cloud `DATABASE_URL`:

```bash
set DATABASE_URL="postgresql://YOUR-NEON-URL"   # PowerShell: $env:DATABASE_URL="postgresql://..."
npx prisma db seed
```

That creates:
- **Admin:** whatever email is in `ADMIN_EMAIL` (default `owner@example.com`)
- **8 test users** (2 per pool): `aarav`, `rohan`, `priya`, `ananya`, `meera`, `zara`, `kabir`, `arjun` (`@test.local`)

---

## Step 5: Alternative — Deploy Directly via Vercel CLI

```bash
npm i -g vercel
cd campus-date-vercel
vercel login
vercel          # follow prompts (adds preview deployment)
vercel --prod   # deploys live to public URL
```

Make sure to add the same Environment Variables in the Vercel dashboard (or with `vercel env add`).

---

## Local Development

```bash
copy .env.example .env       # set DATABASE_URL, JWT_SECRET, ADMIN_EMAIL
docker compose up -d         # optional local Postgres
npm install
npx prisma migrate deploy
npx prisma db seed
npm run dev                  # http://localhost:3000
```

In PowerShell, use `npm.cmd` and `npx.cmd` if script execution is disabled.

---

## Public Launch Checklist

- [ ] Set `EXPOSE_DEV_OTP=false` (or remove it) so OTP codes are never shown on screen
- [ ] Configure `OTP_PROVIDER=resend` (email) or `twilio` (SMS) so real users receive OTP codes
- [ ] Set `APP_URL` to your final Vercel domain (`https://...`)
- [ ] For reliable WebRTC audio/video calls on mobile data (4G/5G), set `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` (e.g., Metered, Twilio, or Cloudflare Calls TURN)
- [ ] Test `/api/health` → should return `{"ok":true,"mode":"vercel-serverless","db":"up"}`
