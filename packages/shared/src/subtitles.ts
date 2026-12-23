import { z } from "zod";

export const SubtitleCueSchema = z
  .object({
    sequence: z.number().int().positive(),
    startTime: z.number().min(0),
    endTime: z.number().min(0),
    text: z.string().trim().min(1).max(1000),
    speaker: z.string().trim().max(80).nullable().optional(),
  })
  .refine((c) => c.endTime >= c.startTime, {
    message: "endTime must be greater than or equal to startTime",
  });

export type SubtitleCue = z.infer<typeof SubtitleCueSchema>;

export const SubtitleCuesSchema = z.array(SubtitleCueSchema);

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(safe * 1000);
  const hrs = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  const pad = (n: number, len = 2) => n.toString().padStart(len, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function formatVttTimestamp(seconds: number): string {
  return formatSrtTimestamp(seconds).replace(",", ".");
}

export function serializeToSrt(cues: ReadonlyArray<SubtitleCue>): string {
  const ordered = cues.slice().sort((a, b) => a.startTime - b.startTime);
  return ordered
    .map((cue, idx) => {
      const body = cue.speaker ? `${cue.speaker}: ${cue.text.trim()}` : cue.text.trim();
      return `${idx + 1}\n${formatSrtTimestamp(cue.startTime)} --> ${formatSrtTimestamp(cue.endTime)}\n${body}`;
    })
    .join("\n\n")
    .concat(ordered.length > 0 ? "\n" : "");
}

export function serializeToVtt(cues: ReadonlyArray<SubtitleCue>): string {
  const ordered = cues.slice().sort((a, b) => a.startTime - b.startTime);
  const blocks = ordered.map((cue, idx) => {
    const body = cue.speaker ? `<v ${cue.speaker}>${cue.text.trim()}` : cue.text.trim();
    return `${idx + 1}\n${formatVttTimestamp(cue.startTime)} --> ${formatVttTimestamp(cue.endTime)}\n${body}`;
  });
  return blocks.length > 0 ? `WEBVTT\n\n${blocks.join("\n\n")}\n` : "WEBVTT\n";
}

export function batchSubtitleCues<T>(items: ReadonlyArray<T>, batchSize = 25): T[][] {
  const safeSize = Math.max(1, Math.floor(batchSize));
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    batches.push(items.slice(i, i + safeSize));
  }
  return batches;
}

export const SUPPORTED_SUBTITLE_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "hi", label: "Hindi" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "ar", label: "Arabic" },
  { code: "zh", label: "Chinese (Simplified)" },
] as const;

export function getLanguageLabel(code: string): string {
  const found = SUPPORTED_SUBTITLE_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase()
  );
  return found ? found.label : code.toUpperCase();
}
