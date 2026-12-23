import { z } from "zod";
import type { JobType } from "./index";

export const JOB_CREDIT_COSTS: Record<JobType, number> = {
  METADATA_EXTRACTION: 0,
  COMPRESSION: 5,
  AUDIO_EXTRACTION: 2,
  TRANSCRIPTION: 8,
  TRANSLATION: 4,
  SUMMARIZATION: 3,
  EMBEDDING_GENERATION: 3,
  SUBTITLE_BURN_IN: 6,
  CLIP_EXTRACTION: 4,
};

export function getJobCreditCost(type: JobType): number {
  return JOB_CREDIT_COSTS[type];
}

export const AddWorkspaceMemberSchema = z.object({
  email: z.email("Valid email address is required"),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

export const CreateApiKeySchema = z.object({
  name: z.string().trim().min(2, "Key name must be at least 2 characters").max(60),
});

export const BillingCheckoutSchema = z.object({
  planTier: z.enum(["PRO", "BUSINESS"]),
});
