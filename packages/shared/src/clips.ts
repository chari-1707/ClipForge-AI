import { z } from "zod";

export const SuggestHighlightsRequestSchema = z.object({
  targetDurationSeconds: z.number().int().min(15).max(180).default(45),
  maxHighlights: z.number().int().min(1).max(8).default(4),
});
export type SuggestHighlightsRequest = z.infer<typeof SuggestHighlightsRequestSchema>;

export const HighlightSuggestionSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    reason: z.string().trim().min(5).max(320),
    startTime: z.number().min(0),
    endTime: z.number().min(0),
  })
  .refine((h) => h.endTime > h.startTime, {
    message: "endTime must be greater than startTime",
  });
export type HighlightSuggestion = z.infer<typeof HighlightSuggestionSchema>;

export const HighlightSuggestionsOutputSchema = z.object({
  highlights: z.array(HighlightSuggestionSchema).min(1).max(10),
});

export const CreateClipRequestSchema = z
  .object({
    title: z.string().trim().min(2, "Clip title must be at least 2 characters").max(100),
    reason: z.string().trim().max(400).optional().nullable(),
    startTime: z.number().min(0),
    endTime: z.number().positive(),
  })
  .refine((c) => c.endTime > c.startTime, {
    message: "Clip end time must be after start time",
  })
  .refine((c) => c.endTime - c.startTime >= 2, {
    message: "Clip must be at least 2 seconds long",
  })
  .refine((c) => c.endTime - c.startTime <= 300, {
    message: "Clip cannot exceed 5 minutes (300 seconds)",
  });
export type CreateClipRequest = z.infer<typeof CreateClipRequestSchema>;

export function clampHighlightWindow(
  startTime: number,
  endTime: number,
  videoDurationSeconds: number
): { startTime: number; endTime: number } | null {
  const maxDur = Number.isFinite(videoDurationSeconds) && videoDurationSeconds > 0
    ? videoDurationSeconds
    : endTime;

  const start = Math.max(0, Math.min(maxDur, startTime));
  const end = Math.max(0, Math.min(maxDur, endTime));
  if (end - start < 2) return null;

  return {
    startTime: Math.round(start * 100) / 100,
    endTime: Math.round(end * 100) / 100,
  };
}
