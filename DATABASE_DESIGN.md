# Database Design

ORM: **Prisma 7** (`packages/db/prisma/schema.prisma` + `packages/db/prisma.config.ts`)
Database: **Neon PostgreSQL** with `pgvector` extension enabled.

## Connection Strategy

- **`DATABASE_URL` (pooled):** Used at runtime by Next.js (`@prisma/adapter-neon`) and worker (`@prisma/adapter-pg`).
- **`DIRECT_URL` (direct):** Used by Prisma CLI migrations via `prisma.config.ts`.

## Models (17)

1. `User` — Clerk ID, email, profile metadata.
2. `Workspace` — Tenant boundary, plan tier, credit balance, storage & processing counters.
3. `WorkspaceMember` — Unique `(workspaceId, userId)` with `OWNER | ADMIN | MEMBER`.
4. `Video` — Source metadata, Cloudinary IDs, `authenticated` delivery type, verification flag.
5. `VideoAsset` — Multiple processed outputs per video (compressed variants, audio, burned-in MP4, thumbnail).
6. `ProcessingJob` — Durable job state machine, idempotency key, BullMQ job ID, cancel flag.
7. `ProcessingTask` — Per-stage progress and error tracking inside a job.
8. `Transcript` — One transcript per video with provider/model provenance.
9. `TranscriptSegment` — Ordered timestamped lines with optional speaker label.
10. `TranscriptChunk` — Semantic windows with `Unsupported("vector(1536)")` for `pgvector` RAG search.
11. `Subtitle` — Language/format (`SRT | VTT`) tracks with editable segment JSON.
12. `VideoSummary` — Short/detailed summaries, takeaways, topics, chapters, discussion points.
13. `VideoChatMessage` — Persisted RAG Q&A history with timestamp citations and groundedness flag.
14. `VideoClip` — Suggested and generated FFmpeg highlight clips.
15. `UsageRecord` — Idempotent credit & resource usage ledger.
16. `Subscription` — Stripe-ready plan state.
17. `ApiKey` — Hashed/encrypted programmatic keys scoped to workspace.

> Note: After the initial migration runs against Neon, add an HNSW cosine index on `TranscriptChunk(embedding)` via SQL migration when embeddings are wired in Milestone 7.
