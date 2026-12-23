import { z } from "zod";

export const QueueNames = {
  MEDIA_PROBE: "media-probe",
  VIDEO_FFMPEG: "video-ffmpeg",
  AI_PIPELINE: "ai-pipeline",
  VIDEO_CLIPS: "video-clips",
} as const;

export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];

export const JobTypeSchema = z.enum([
  "METADATA_EXTRACTION",
  "COMPRESSION",
  "AUDIO_EXTRACTION",
  "TRANSCRIPTION",
  "TRANSLATION",
  "SUMMARIZATION",
  "EMBEDDING_GENERATION",
  "SUBTITLE_BURN_IN",
  "CLIP_EXTRACTION",
]);
export type JobType = z.infer<typeof JobTypeSchema>;

export const JobStatusSchema = z.enum([
  "QUEUED",
  "DOWNLOADING",
  "PROCESSING",
  "COMPRESSING",
  "TRANSCRIBING",
  "GENERATING_OUTPUTS",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const WorkspaceRoleSchema = z.enum(["OWNER", "ADMIN", "MEMBER"]);
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>;

export const PlanTierSchema = z.enum(["FREE", "PRO", "BUSINESS"]);
export type PlanTier = z.infer<typeof PlanTierSchema>;

export const VideoStatusSchema = z.enum([
  "UPLOADING",
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
]);
export type VideoStatus = z.infer<typeof VideoStatusSchema>;

export const ALLOWED_JOB_TRANSITIONS: Record<JobStatus, ReadonlyArray<JobStatus>> = {
  QUEUED: ["DOWNLOADING", "PROCESSING", "FAILED", "CANCELLED"],
  DOWNLOADING: ["PROCESSING", "COMPRESSING", "TRANSCRIBING", "FAILED", "CANCELLED"],
  PROCESSING: ["COMPRESSING", "TRANSCRIBING", "GENERATING_OUTPUTS", "COMPLETED", "FAILED", "CANCELLED"],
  COMPRESSING: ["GENERATING_OUTPUTS", "COMPLETED", "FAILED", "CANCELLED"],
  TRANSCRIBING: ["GENERATING_OUTPUTS", "COMPLETED", "FAILED", "CANCELLED"],
  GENERATING_OUTPUTS: ["COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  FAILED: ["QUEUED"],
  CANCELLED: ["QUEUED"],
};

export function canTransitionJobStatus(from: JobStatus, to: JobStatus): boolean {
  return ALLOWED_JOB_TRANSITIONS[from].includes(to);
}

export const TERMINAL_JOB_STATUSES: ReadonlyArray<JobStatus> = [
  "COMPLETED",
  "FAILED",
  "CANCELLED",
];

export const ACTIVE_JOB_STATUSES: ReadonlyArray<JobStatus> = [
  "QUEUED",
  "DOWNLOADING",
  "PROCESSING",
  "COMPRESSING",
  "TRANSCRIBING",
  "GENERATING_OUTPUTS",
];

export const CompressionPresetSchema = z.enum([
  "FAST",
  "BALANCED",
  "MAXIMUM",
  "CUSTOM",
]);
export type CompressionPreset = z.infer<typeof CompressionPresetSchema>;

export const VideoCodecSchema = z.enum(["libx264", "libx265"]);
export type VideoCodec = z.infer<typeof VideoCodecSchema>;

export const AudioCodecSchema = z.enum(["aac", "libopus", "copy"]);
export type AudioCodec = z.infer<typeof AudioCodecSchema>;

export const EncodingPresetSchema = z.enum([
  "ultrafast",
  "superfast",
  "veryfast",
  "faster",
  "fast",
  "medium",
  "slow",
  "slower",
]);
export type EncodingPreset = z.infer<typeof EncodingPresetSchema>;

export const CompressionSettingsSchema = z.object({
  preset: CompressionPresetSchema.default("BALANCED"),
  videoCodec: VideoCodecSchema.default("libx264"),
  audioCodec: AudioCodecSchema.default("aac"),
  crf: z.number().int().min(16).max(40).default(23),
  encodingPreset: EncodingPresetSchema.default("medium"),
  maxWidth: z.number().int().min(320).max(3840).nullable().default(1920),
  maxHeight: z.number().int().min(240).max(2160).nullable().default(1080),
  targetVideoBitrateKbps: z.number().int().min(200).max(25000).nullable().default(null),
  audioBitrateKbps: z.number().int().min(32).max(320).default(128),
});
export type CompressionSettings = z.infer<typeof CompressionSettingsSchema>;

export const COMPRESSION_PRESETS: Record<
  Exclude<CompressionPreset, "CUSTOM">,
  CompressionSettings
> = {
  FAST: {
    preset: "FAST",
    videoCodec: "libx264",
    audioCodec: "aac",
    crf: 26,
    encodingPreset: "veryfast",
    maxWidth: 1920,
    maxHeight: 1080,
    targetVideoBitrateKbps: null,
    audioBitrateKbps: 128,
  },
  BALANCED: {
    preset: "BALANCED",
    videoCodec: "libx264",
    audioCodec: "aac",
    crf: 23,
    encodingPreset: "medium",
    maxWidth: 1920,
    maxHeight: 1080,
    targetVideoBitrateKbps: null,
    audioBitrateKbps: 128,
  },
  MAXIMUM: {
    preset: "MAXIMUM",
    videoCodec: "libx265",
    audioCodec: "aac",
    crf: 28,
    encodingPreset: "slow",
    maxWidth: 1280,
    maxHeight: 720,
    targetVideoBitrateKbps: null,
    audioBitrateKbps: 96,
  },
};

export const SUPPORTED_UPLOAD_MIME_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;

export const SUPPORTED_UPLOAD_EXTENSIONS = [".mp4", ".mov", ".webm"] as const;

export const DEFAULT_MAX_UPLOAD_BYTES = 104_857_600; // 100 MB (Cloudinary free tier limit)

export const PLAN_LIMITS: Record<
  PlanTier,
  {
    name: string;
    priceMonthlyUsd: number;
    maxVideos: number;
    maxStorageBytes: number;
    monthlyCredits: number;
    maxVideoSizeBytes: number;
    maxMembers: number;
  }
> = {
  FREE: {
    name: "Starter",
    priceMonthlyUsd: 0,
    maxVideos: 25,
    maxStorageBytes: 2 * 1024 * 1024 * 1024, // 2 GB
    monthlyCredits: 120,
    maxVideoSizeBytes: DEFAULT_MAX_UPLOAD_BYTES,
    maxMembers: 1,
  },
  PRO: {
    name: "Pro",
    priceMonthlyUsd: 19,
    maxVideos: 250,
    maxStorageBytes: 50 * 1024 * 1024 * 1024, // 50 GB
    monthlyCredits: 1200,
    maxVideoSizeBytes: 500 * 1024 * 1024,
    maxMembers: 5,
  },
  BUSINESS: {
    name: "Studio",
    priceMonthlyUsd: 49,
    maxVideos: 1500,
    maxStorageBytes: 250 * 1024 * 1024 * 1024, // 250 GB
    monthlyCredits: 5000,
    maxVideoSizeBytes: 2 * 1024 * 1024 * 1024,
    maxMembers: 25,
  },
};

export function formatBytes(bytes: number | bigint, decimals = 1): string {
  const value = typeof bytes === "bigint" ? Number(bytes) : bytes;
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(value) / Math.log(k)), sizes.length - 1);
  const scaled = value / Math.pow(k, i);
  return `${scaled.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00:00.00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const cs = Math.floor((seconds - Math.floor(seconds)) * 100);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}.${pad(cs)}`;
}

export function calculateCompressionSavings(
  originalBytes: number | bigint,
  compressedBytes: number | bigint
): number {
  const orig = typeof originalBytes === "bigint" ? Number(originalBytes) : originalBytes;
  const comp = typeof compressedBytes === "bigint" ? Number(compressedBytes) : compressedBytes;
  if (orig <= 0) return 0;
  const pct = ((orig - comp) / orig) * 100;
  return Number(Math.max(-999, Math.min(100, pct)).toFixed(1));
}

export function l2Normalize(vector: number[]): number[] {
  let sumSq = 0;
  for (const val of vector) sumSq += val * val;
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vector;
  return vector.map((val) => val / norm);
}

export function slugifyWorkspaceName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export const CreateJobPayloadSchema = z.object({
  jobId: z.string().min(1),
  workspaceId: z.string().min(1),
  videoId: z.string().min(1),
  type: JobTypeSchema,
  idempotencyKey: z.string().min(8),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type CreateJobPayload = z.infer<typeof CreateJobPayloadSchema>;

export function getQueueForJobType(type: JobType): QueueName {
  switch (type) {
    case "METADATA_EXTRACTION":
      return QueueNames.MEDIA_PROBE;
    case "COMPRESSION":
    case "AUDIO_EXTRACTION":
    case "SUBTITLE_BURN_IN":
      return QueueNames.VIDEO_FFMPEG;
    case "CLIP_EXTRACTION":
      return QueueNames.VIDEO_CLIPS;
    case "TRANSCRIPTION":
    case "TRANSLATION":
    case "SUMMARIZATION":
    case "EMBEDDING_GENERATION":
      return QueueNames.AI_PIPELINE;
  }
}

export const CreateWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(60),
});

export const CLOUDINARY_CHUNK_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB

export function hasAllowedVideoExtension(filename: string): boolean {
  const lower = filename.trim().toLowerCase();
  return SUPPORTED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function sanitizeTitleFromFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const withoutExt = base.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 120) : "Untitled Video";
}

export const UploadSignRequestSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Filename is required")
    .max(255)
    .refine(
      (name) => !name.includes("..") && !name.includes("/") && !name.includes("\\"),
      "Invalid filename"
    )
    .refine(hasAllowedVideoExtension, "Supported formats are MP4, MOV, and WebM"),
  mimeType: z.enum(SUPPORTED_UPLOAD_MIME_TYPES, {
    message: "Unsupported MIME type. Use video/mp4, video/quicktime, or video/webm.",
  }),
  fileSizeBytes: z
    .number()
    .int()
    .positive("File cannot be empty")
    .max(2 * 1024 * 1024 * 1024, "File exceeds maximum supported upload size"),
});
export type UploadSignRequest = z.infer<typeof UploadSignRequestSchema>;

export const CreateVideoSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
  description: z.string().trim().max(1000).optional().nullable(),
  originalFilename: z.string().trim().min(1).max(255),
  mimeType: z.enum(SUPPORTED_UPLOAD_MIME_TYPES),
  cloudinaryPublicId: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .regex(/^[a-zA-Z0-9/_-]+$/, "Invalid Cloudinary public ID"),
  cloudinaryAssetId: z.string().trim().max(128).optional().nullable(),
});
export type CreateVideoInput = z.infer<typeof CreateVideoSchema>;

export const UpdateVideoSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(120).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
});
export type UpdateVideoInput = z.infer<typeof UpdateVideoSchema>;

export const ListVideosQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: VideoStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export function isPublicIdScopedToWorkspace(
  publicId: string,
  workspaceId: string
): boolean {
  const expectedPrefix = `clipforge/${workspaceId}/`;
  return (
    publicId.startsWith(expectedPrefix) &&
    !publicId.includes("..") &&
    publicId.length > expectedPrefix.length
  );
}

export const CreateJobRequestSchema = z.object({
  videoId: z.string().min(1, "videoId is required"),
  type: JobTypeSchema,
  idempotencyKey: z
    .string()
    .trim()
    .min(8)
    .max(160)
    .regex(/^[a-zA-Z0-9:_-]+$/, "Invalid idempotency key")
    .optional(),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type CreateJobRequest = z.infer<typeof CreateJobRequestSchema>;

export const ListJobsQuerySchema = z.object({
  videoId: z.string().min(1).optional(),
  status: JobStatusSchema.optional(),
  type: JobTypeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const WORKER_HEARTBEAT_KEY = "clipforge:worker:heartbeat";
export const WORKER_HEARTBEAT_TTL_SECONDS = 45;

export const WorkerHeartbeatSchema = z.object({
  workerId: z.string(),
  hostname: z.string(),
  startedAt: z.string(),
  updatedAt: z.string(),
  queues: z.array(z.string()),
  concurrencyFfmpeg: z.number().int().positive(),
  concurrencyAi: z.number().int().positive(),
  ffmpegVersion: z.string().nullable(),
});
export type WorkerHeartbeat = z.infer<typeof WorkerHeartbeatSchema>;

export const JOB_RETRY_CONFIG = {
  attempts: 3,
  backoffDelayMs: 5_000,
  removeOnCompleteCount: 200,
  removeOnFailCount: 500,
} as const;

export const JOB_TIMEOUT_MS: Record<JobType, number> = {
  METADATA_EXTRACTION: 60_000,
  COMPRESSION: 20 * 60_000,
  AUDIO_EXTRACTION: 5 * 60_000,
  TRANSCRIPTION: 15 * 60_000,
  TRANSLATION: 10 * 60_000,
  SUMMARIZATION: 5 * 60_000,
  EMBEDDING_GENERATION: 5 * 60_000,
  SUBTITLE_BURN_IN: 20 * 60_000,
  CLIP_EXTRACTION: 10 * 60_000,
};

export function getDefaultTasksForJobType(
  type: JobType
): ReadonlyArray<{ name: string; sequence: number }> {
  switch (type) {
    case "METADATA_EXTRACTION":
      return [
        { name: "download_source", sequence: 1 },
        { name: "ffprobe_inspect", sequence: 2 },
        { name: "persist_metadata", sequence: 3 },
      ];
    case "COMPRESSION":
      return [
        { name: "download_source", sequence: 1 },
        { name: "ffmpeg_encode", sequence: 2 },
        { name: "upload_output", sequence: 3 },
        { name: "persist_metrics", sequence: 4 },
      ];
    case "AUDIO_EXTRACTION":
      return [
        { name: "download_source", sequence: 1 },
        { name: "ffmpeg_extract_audio", sequence: 2 },
        { name: "upload_audio", sequence: 3 },
      ];
    case "TRANSCRIPTION":
      return [
        { name: "prepare_audio", sequence: 1 },
        { name: "stt_transcribe", sequence: 2 },
        { name: "persist_transcript", sequence: 3 },
      ];
    case "TRANSLATION":
      return [
        { name: "batch_translate", sequence: 1 },
        { name: "persist_subtitles", sequence: 2 },
      ];
    case "SUMMARIZATION":
      return [
        { name: "analyze_transcript", sequence: 1 },
        { name: "persist_summary", sequence: 2 },
      ];
    case "EMBEDDING_GENERATION":
      return [
        { name: "chunk_transcript", sequence: 1 },
        { name: "embed_chunks", sequence: 2 },
        { name: "persist_vectors", sequence: 3 },
      ];
    case "SUBTITLE_BURN_IN":
      return [
        { name: "download_source", sequence: 1 },
        { name: "ffmpeg_burn_subtitles", sequence: 2 },
        { name: "upload_output", sequence: 3 },
      ];
    case "CLIP_EXTRACTION":
      return [
        { name: "download_source", sequence: 1 },
        { name: "ffmpeg_cut_clip", sequence: 2 },
        { name: "upload_clip", sequence: 3 },
      ];
  }
}

export function buildJobIdempotencyKey(
  workspaceId: string,
  videoId: string,
  type: JobType,
  fingerprint: string
): string {
  const safe = fingerprint.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "default";
  return `${workspaceId}:${videoId}:${type}:${safe}`;
}

export const ApiErrorSchema = z.object({
  error: z.string(),
  code: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export * from "./subtitles";
export * from "./rag";
export * from "./clips";
export * from "./billing";
