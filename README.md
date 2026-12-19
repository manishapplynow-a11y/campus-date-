# 💖 Campus Date (Vercel Edition)

Real-time stranger dating web app — 5-minute blind chats, strict 4-pool matchmaking, voice notes, mutual-consent WebRTC audio/video calls, permanent block + reason, and full `/admin` control center.

Built for **zero-config Vercel deployment** using Next.js App Router + Prisma + PostgreSQL (Neon / Supabase / Vercel Postgres).

- **Deploy guide:** see `VERCEL_DEPLOY.md`
- **Health check:** `GET /api/health`
- **Seed:** `npx prisma db seed` (creates `ADMIN_EMAIL` + 8 test users, 2 per pool)
- **No college affiliation:** open platform for adults (18+), no `.edu` checks or ID uploads.
