# AGENTS.md — ClipForge AI Engineering Rules

1. **Strict TypeScript:** Avoid `any`; use `zod` for all external input validation.
2. **Security:** Verify authenticated user and workspace membership on every backend route. Never expose secrets in `NEXT_PUBLIC_*`. Never interpolate user input into shell commands — always pass FFmpeg/FFprobe arguments as arrays via `spawn`.
3. **Real data only:** Never hardcode fake dashboard stats, simulated progress bars, or placeholder AI outputs.
4. **Next.js 16 convention:** Route middleware lives in `src/proxy.ts` (not `middleware.ts`).
5. **Prisma 7 convention:** Migration URL lives in `packages/db/prisma.config.ts`. Use `@prisma/adapter-neon` in Next.js and `@prisma/adapter-pg` in `worker/`.
6. **AI providers:** Default to `$0` free-tier adapters (Groq STT/LLM, Gemini embeddings at 1536 dims L2-normalized) while keeping OpenAI drop-in compatible.
7. **Verification:** Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` after every milestone.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
