# ClipForge AI — Project Specification

ClipForge AI is an AI-powered video processing and intelligence SaaS platform designed as a deployable modular monolith with an isolated FFmpeg background worker.

## Core Capabilities

1. Direct signed video uploads (Cloudinary, MP4/MOV/WebM, configurable 100 MB free-tier cap).
2. FFmpeg video compression (`FAST`, `BALANCED`, `MAXIMUM`, `CUSTOM`, H.264/H.265) with measured byte savings and comparison player.
3. Speech-to-text transcription with timestamped segments.
4. Subtitle generation, editing, timing adjustment, SRT/VTT export, and burned-in MP4 export.
5. Contextual batched multilingual subtitle translation.
6. AI summaries, key takeaways, topics, and timestamped chapters.
7. Grounded RAG "chat with video" via `pgvector` with clickable timestamp citations.
8. Transcript-based highlight detection and FFmpeg clip extraction.
9. Multi-tenant workspaces (`OWNER`, `ADMIN`, `MEMBER`), usage metering, and subscription-ready billing schema.

## Budget & Provider Policy

Default providers target **\$0 free tiers** (no credit card required for local dev & Vercel deployment):
- STT: Groq (`whisper-large-v3-turbo`) — swappable to OpenAI via `AI_STT_PROVIDER`.
- LLM: Groq / Gemini — swappable to OpenAI via `AI_LLM_PROVIDER`.
- Embeddings: Gemini (`gemini-embedding-001`, 1536 dims, L2-normalized) — swappable to OpenAI via `AI_EMBEDDING_PROVIDER`.
