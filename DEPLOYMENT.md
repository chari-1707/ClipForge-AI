# ClipForge AI — \$0 Deployment Guide

This guide deploys **ClipForge AI** cleanly using **\$0 free tiers** (Vercel Hobby + free managed services + Dockerized worker running locally or on an optional free VPS).

---

## 1. Create Free-Tier Accounts (No Credit Card Required)

| Service | What to Copy |
|---|---|
| **Neon PostgreSQL** ([neon.tech](https://neon.tech)) | Pooled `DATABASE_URL` & Direct `DIRECT_URL` |
| **Clerk** ([clerk.com](https://clerk.com)) | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (and optional `CLERK_WEBHOOK_SECRET`) |
| **Cloudinary** ([cloudinary.com](https://cloudinary.com)) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (free tier cap: 100 MB/video) |
| **Upstash Redis** ([upstash.com](https://upstash.com)) | `REDIS_URL` (`rediss://...` TLS connection string) |
| **Groq** ([console.groq.com](https://console.groq.com)) | `GROQ_API_KEY` (free Whisper STT `whisper-large-v3-turbo` + Llama 3.3 70B LLM) |
| **Google AI Studio** ([aistudio.google.com](https://aistudio.google.com)) | `GEMINI_API_KEY` (free `gemini-embedding-001` embeddings at 1536 dims) |

Optional (leave blank if unused):
- `OPENAI_API_KEY` (only if switching `AI_*_PROVIDER=openai`)
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` (Stripe **Test Mode** is \$0)
- `ENCRYPTION_KEY` (generate with `openssl rand -hex 32` for AES-256-GCM API key encryption)
- `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` (free Sentry error tracking)

---

## 2. Initialize Neon PostgreSQL + `pgvector`

```bash
cp .env.example .env
# Fill in DATABASE_URL and DIRECT_URL in .env

npm install
npm run db:generate
npm run db:push
```

Then run the HNSW vector index SQL once in the Neon SQL Editor (or `psql "$DIRECT_URL"`):
```bash
psql "$DIRECT_URL" -f packages/db/prisma/migrations/0001_pgvector_hnsw_index/migration.sql
```

---

## 3. Deploy Web App to Vercel Hobby (\$0)

1. Push this repository to GitHub.
2. Import the repository in [vercel.com/new](https://vercel.com/new).
3. Framework preset: **Next.js** (root directory `./` — zero extra config needed).
4. Add your environment variables from `.env.example` into **Vercel → Project Settings → Environment Variables**.
   - Set `NEXT_PUBLIC_APP_URL` to your `https://<your-app>.vercel.app` URL.
5. Deploy!
6. Verify `https://<your-app>.vercel.app/api/health` returns `{ "status": "ok", "databaseReachable": true }`.

---

## 4. Run the FFmpeg Background Worker

Vercel serverless functions cannot execute continuous BullMQ loops or FFmpeg encoding. Run the worker independently connected to the **same** `DATABASE_URL`, `REDIS_URL`, `CLOUDINARY_*`, `GROQ_API_KEY`, and `GEMINI_API_KEY`:

### Option A — Local Machine (Recommended for Resume Demos, \$0)
```bash
# Uses your local FFmpeg n9.1 directly
npm run worker:dev

# Or via Docker Compose
docker compose up --build worker
```
The topbar badge on your live `*.vercel.app` site will switch from **`Worker Offline`** to **`Worker Online`** within 15 seconds via the Redis heartbeat!

### Option B — Always-On Free VPS (Optional)
On an Ubuntu VPS (e.g., Oracle Cloud Always Free ARM):
```bash
git clone <your-repo-url>
cd Resume_SAAS
cp .env.example .env   # Fill worker-required vars only (no Clerk/Stripe secrets)
docker compose up -d --build
```

---

## 5. Post-Deploy Smoke Test Checklist

- [ ] `/api/health` returns HTTP `200` and `databaseReachable: true`.
- [ ] Sign up / sign in via Clerk redirects to `/dashboard` and creates personal workspace.
- [ ] Upload a small MP4 (< 100 MB) on `/upload` → appears in `/videos` → plays on `/videos/[id]`.
- [ ] Start worker → topbar badge reads **`Worker Online`**.
- [ ] Click **Verify with FFprobe** → Media Inspector switches to **`FFprobe Verified`**.
- [ ] Run **Compression (Balanced)** → comparison player displays real measured savings % and download works.
- [ ] Run **Generate Transcript** → timestamped cues appear and click-to-seek jumps the video.
- [ ] Open **Subtitles** → generate track, edit a cue, save, toggle live overlay, download `.srt`/`.vtt`.
- [ ] Open **Summary & Chat** → generate summary/chapters, click **Index for Chat**, ask a question → citation jumps to timestamp.
- [ ] Open **Clips** → suggest highlights or cut a custom clip → preview & download MP4.
- [ ] Open `/billing` → verify credit ledger charges and storage quota match real usage.
