# ClipForge AI

Precision video engineering and AI intelligence SaaS — built as a modular monolith with Next.js 16, Neon PostgreSQL (`pgvector`), Prisma 7, Cloudinary, Redis/BullMQ, FFmpeg, and a \$0 provider-agnostic AI layer.

## Architecture

- **Web App (`src/`):** Next.js App Router (Vercel-compatible) with Clerk auth (`src/proxy.ts`), dark obsidian UI, Zod-validated Route Handlers, and real database queries.
- **Shared Contracts (`packages/shared/`):** Zod schemas, job enums, state-transition guard, compression presets, queue router, and formatting helpers.
- **Database Package (`packages/db/`):** Prisma 7 schema (`prisma.config.ts`) with Neon serverless adapter (`@prisma/adapter-neon`) for Vercel and Node TCP adapter (`@prisma/adapter-pg`) for the worker.
- **Worker (`worker/`):** Independent Node.js/TypeScript process (FFmpeg/FFprobe + BullMQ) that never depends on Next.js remaining alive.

## \$0 Free-Tier Stack

| Layer | Service |
|---|---|
| Hosting (Web) | Vercel Hobby |
| Database + Vectors | Neon PostgreSQL + `pgvector` (Free Tier) |
| Authentication | Clerk (Free Tier) |
| Media Storage | Cloudinary (Free Tier, 100 MB video cap) |
| Queue | Local Docker Redis / Upstash Redis (Free Tier) |
| Speech-to-Text | Groq (`whisper-large-v3-turbo`, Free Tier) — optional OpenAI |
| LLM | Groq / Google Gemini (Free Tier) — optional OpenAI |
| Embeddings | Google Gemini (`gemini-embedding-001`, 1536 dims, L2-normalized) — optional OpenAI |

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Generate Prisma client
npm run db:generate

# 4. Push schema or run migrations (after setting DATABASE_URL & DIRECT_URL)
npm run db:migrate

# 5. Start Next.js dev server
npm run dev

# 6. Start worker stub (in a separate terminal)
npm run worker:dev
```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Milestone Status

- [x] **Milestone 1 — Foundation:** Workspaces, Prisma 7 + `pgvector` schema, Clerk auth (`proxy.ts`) + lazy DB user/workspace upsert, Zod env validation, obsidian marketing + dashboard UI, unit tests.
- [x] **Milestone 2 — Video Upload:** Signed direct-to-Cloudinary chunked uploads, server-side Admin API verification, authenticated playback/download URLs, Video Library (grid/list + search/filter), and Individual Video Workspace (`/videos/[id]`).
- [x] **Milestone 3 — Background Processing:** BullMQ + `ioredis` 4-queue topology, distributed Redis rate limiting, job lifecycle APIs (create/idempotency/list/retry/cancel), Dockerized worker with FFmpeg detection & Redis heartbeat, `docker-compose.yml`, and live polling Queue Monitor UI.
- [x] **Milestone 4 — Video Compression:** Safe `spawn` FFprobe & FFmpeg wrappers with real progress parsing and cancellation, worker Cloudinary download/upload, `METADATA_EXTRACTION` & `COMPRESSION` processors, `GET /api/videos/[id]/assets`, and Compression Lab comparison UI.
- [x] **Milestone 5 — AI Transcription:** FFmpeg mono 16kHz audio extraction + offset-verified chunk splitting, provider-agnostic Groq Whisper (`\$0`) / OpenAI STT adapter, `AUDIO_EXTRACTION` & `TRANSCRIPTION` processors, `GET /api/videos/[id]/transcript`, and player-synced Transcript Studio UI.
- [x] **Milestone 6 — Subtitle Management:** Pure SRT/VTT engine, provider-agnostic LLM adapter (Groq / Gemini / OpenAI), contextual batched `TRANSLATION` processor, FFmpeg `SUBTITLE_BURN_IN` processor, subtitle CRUD/download APIs, interactive cue editor, and live caption overlay.
- [x] **Milestone 7 — Video Intelligence & RAG Chat:** Semantic transcript chunker, `pgvector` HNSW migration SQL, Gemini (`1536` dims L2-normalized) / OpenAI embedding adapters, `SUMMARIZATION` & `EMBEDDING_GENERATION` processors, grounded citation-verified chat API, cross-video semantic search (`/api/search`), and `/ai-tools` hub.
- [x] **Milestone 8 — Highlight Extraction & Clips:** Transcript-based AI highlight detector (`POST /api/videos/[id]/highlights`), frame-accurate FFmpeg clip slicer, `CLIP_EXTRACTION` processor, clip CRUD/signed download APIs, and Clips Studio UI (all 6 `/videos/[id]` tabs live!).
- [x] **Milestone 9 — SaaS Capabilities:** Team Workspaces UI + RBAC member APIs, race-condition-proof atomic credit metering/refunds, AES-256-GCM encrypted API keys, live Billing/Usage Ledger UI, and verified Stripe checkout/webhook routes (test mode `\$0`).
- [x] **Milestone 10 — Security Hardening, CI/CD & Deployment Ready:** Static security audit (0 secret leaks, 0 shell interpolation, 28/28 API routes verified), security headers in `next.config.ts`, GitHub Actions CI (`.github/workflows/ci.yml`), and complete \$0 [DEPLOYMENT.md](DEPLOYMENT.md) guide.

> **Deployment status:** Codebase, Docker image definition, CI workflow, and deployment docs are complete. Live public deployment happens once you push to GitHub and connect your free Neon, Clerk, Cloudinary, Upstash, Groq, Gemini, and Vercel accounts following [DEPLOYMENT.md](DEPLOYMENT.md).
