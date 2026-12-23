-- Run after initial Prisma schema migration on Neon PostgreSQL.
-- Adds an HNSW cosine similarity index for fast pgvector RAG retrieval.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE INDEX IF NOT EXISTS "TranscriptChunk_embedding_hnsw_idx"
  ON "TranscriptChunk"
  USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
