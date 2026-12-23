import type { CompressionSettings } from "@clipforge/shared";

export function parseFrameRate(raw: string | undefined | null): number | null {
  if (!raw || raw === "0/0") return null;
  const parts = raw.split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 100) / 100;
    }
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

/**
 * Computes an aspect-preserving scale filter that never upscales
 * and guarantees even width/height (required by yuv420p H.264/H.265 encoders).
 */
export function buildScaleFilter(
  maxWidth: number | null,
  maxHeight: number | null,
  sourceWidth?: number | null,
  sourceHeight?: number | null
): string | null {
  if (!maxWidth && !maxHeight) {
    return "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  }

  // If we know the source fits inside the bounding box, only enforce even dimensions
  if (
    sourceWidth &&
    sourceHeight &&
    (!maxWidth || sourceWidth <= maxWidth) &&
    (!maxHeight || sourceHeight <= maxHeight)
  ) {
    return "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  }

  const w = maxWidth ?? 1920;
  const h = maxHeight ?? 1080;
  return `scale=w='min(iw,${w})':h='min(ih,${h})':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
}

/**
 * Builds a strict FFmpeg argument array (never interpolated into a shell string).
 */
export function buildCompressionArgs(
  inputPath: string,
  outputPath: string,
  settings: CompressionSettings,
  source?: { width?: number | null; height?: number | null }
): string[] {
  const args: string[] = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostats",
    "-i",
    inputPath,
    "-map",
    "0:v:0",
    "-map",
    "0:a?",
  ];

  const scaleFilter = buildScaleFilter(
    settings.maxWidth,
    settings.maxHeight,
    source?.width,
    source?.height
  );
  if (scaleFilter) {
    args.push("-vf", scaleFilter);
  }

  // Video codec & encoding options
  args.push("-c:v", settings.videoCodec);
  args.push("-preset", settings.encodingPreset);
  args.push("-pix_fmt", "yuv420p");

  if (settings.targetVideoBitrateKbps) {
    args.push("-b:v", `${settings.targetVideoBitrateKbps}k`);
    args.push("-maxrate", `${Math.round(settings.targetVideoBitrateKbps * 1.25)}k`);
    args.push("-bufsize", `${settings.targetVideoBitrateKbps * 2}k`);
  } else {
    args.push("-crf", String(settings.crf));
  }

  // Apple/Safari compatibility tag for H.265 in MP4 container
  if (settings.videoCodec === "libx265") {
    args.push("-tag:v", "hvc1");
  }

  // Audio codec
  if (settings.audioCodec === "copy") {
    args.push("-c:a", "copy");
  } else {
    args.push("-c:a", settings.audioCodec);
    args.push("-b:a", `${settings.audioBitrateKbps}k`);
  }

  // Fast web playback moov atom + structured progress output on stdout
  args.push("-movflags", "+faststart", "-progress", "pipe:1", outputPath);

  return args;
}

export function parseFfmpegProgressLine(
  line: string,
  totalDurationSeconds: number
): number | null {
  if (!totalDurationSeconds || totalDurationSeconds <= 0) return null;
  const trimmed = line.trim();
  if (!trimmed.startsWith("out_time_us=")) return null;
  const us = Number(trimmed.slice("out_time_us=".length));
  if (!Number.isFinite(us) || us < 0) return null;
  const seconds = us / 1_000_000;
  return Math.max(0, Math.min(99, Math.round((seconds / totalDurationSeconds) * 100)));
}
