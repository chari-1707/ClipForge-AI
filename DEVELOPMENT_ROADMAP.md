# Development Roadmap

Sequential milestones with mandatory verification (`typecheck`, `lint`, `test`, `build`):

1. **Milestone 1 — Foundation** *(Completed)*
2. **Milestone 2 — Video Upload** *(Completed)*
3. **Milestone 3 — Background Processing** (Redis/BullMQ queues, Docker worker, retries, cancellation, polling UI)
4. **Milestone 4 — Video Compression & Metadata** (FFprobe verification, FFmpeg presets, comparison player, real savings metrics)
5. **Milestone 5 — AI Transcription** (FFmpeg audio extraction, chunking, Groq Whisper / OpenAI adapter, timestamped viewer)
6. **Milestone 6 — Subtitle Management** (SRT/VTT serializers, editor, contextual batched translation, burned-in MP4)
7. **Milestone 7 — Video Intelligence & RAG** (Summaries, chapters, `pgvector` embeddings, grounded chat with clickable timestamps)
8. **Milestone 8 — Highlight Extraction & Clips** (Transcript highlight discovery, FFmpeg clip cutting, preview/download)
9. **Milestone 9 — SaaS Capabilities** (Team workspaces UI, RBAC, atomic credit enforcement, Stripe test mode)
10. **Milestone 10 — Production Deployment** (Security review, Sentry, GitHub Actions CI, Vercel + worker deployment guide)
