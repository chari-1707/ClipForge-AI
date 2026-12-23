# Architecture Overview

ClipForge AI follows a **modular monolithic architecture** with two separate runtime processes sharing TypeScript contracts (`packages/shared`) and database models (`packages/db`).

## Runtime Topology

```text
Browser
  ├── Direct signed upload ──► Cloudinary (authenticated assets)
  └── HTTPS requests ────────► Next.js 16 App Router (Vercel)
                                 ├── Clerk Auth (src/proxy.ts)
                                 ├── Neon PostgreSQL (@prisma/adapter-neon)
                                 └── BullMQ Producer ──► Redis (Upstash / Docker)
                                                               │
Docker Worker (worker/) ◄──────────────────────────────────────┘
  ├── @prisma/adapter-pg ──► Neon PostgreSQL (source of truth)
  ├── FFprobe / FFmpeg (strict spawn argument arrays)
  ├── Cloudinary download / upload
  └── AI adapters (Groq / Gemini / OpenAI)
```

## Key ADRs

- **ADR-001 (npm workspaces):** Root Next.js app + `packages/shared` + `packages/db` + `worker/` provides strict type sharing with zero extra global package manager install and zero-config Vercel deploys.
- **ADR-002 (Next.js 16 `proxy.ts`):** Uses `src/proxy.ts` instead of deprecated `middleware.ts`.
- **ADR-003 (Dual Clerk sync):** Combines lazy idempotent DB upsert inside `requireAuthenticatedContext()` with verified Svix webhook handling (`/api/webhooks/clerk`) so local dev works without tunnels and eliminates first-login race conditions.
- **ADR-004 (Provider-agnostic AI adapters):** Configures STT, LLM, and embeddings via environment variables so free-tier Groq/Gemini and paid OpenAI are drop-in interchangeable.
- **ADR-005 (Separate `TranscriptChunk` table):** Embeddings live on semantic 30–60s windows (`vector(1536)` + L2 normalization), not individual short subtitle cues.
