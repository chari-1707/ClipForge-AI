"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileVideo,
  Film,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  SUPPORTED_UPLOAD_MIME_TYPES,
  formatBytes,
  formatDuration,
  hasAllowedVideoExtension,
  sanitizeTitleFromFilename,
} from "@clipforge/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type UploadPhase =
  | "idle"
  | "selected"
  | "signing"
  | "uploading"
  | "verifying"
  | "done"
  | "cancelled"
  | "error";

interface SignedPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  type: "authenticated";
  allowedFormats: string;
  uploadUrl: string;
  chunkSizeBytes: number;
  maxUploadBytes: number;
}

interface CloudinaryUploadResponse {
  public_id: string;
  asset_id?: string;
  error?: { message?: string };
}

interface LocalVideoProbe {
  duration: number | null;
  width: number | null;
  height: number | null;
}

export function VideoDropzone({
  maxUploadBytes,
  readyToUpload,
}: {
  maxUploadBytes: number;
  readyToUpload: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const cancelledRef = useRef(false);

  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [localMeta, setLocalMeta] = useState<LocalVideoProbe>({
    duration: null,
    width: null,
    height: null,
  });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bytesUploaded, setBytesUploaded] = useState(0);
  const [speedBytesPerSec, setSpeedBytesPerSec] = useState(0);

  const probeLocalFile = useCallback((selected: File) => {
    const objectUrl = URL.createObjectURL(selected);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.onloadedmetadata = () => {
      setLocalMeta({
        duration: Number.isFinite(probe.duration) ? probe.duration : null,
        width: probe.videoWidth || null,
        height: probe.videoHeight || null,
      });
      URL.revokeObjectURL(objectUrl);
    };
    probe.onerror = () => {
      setLocalMeta({ duration: null, width: null, height: null });
      URL.revokeObjectURL(objectUrl);
    };
    probe.src = objectUrl;
  }, []);

  const handleFilePick = useCallback(
    (selected: File | null) => {
      if (!selected) return;
      setErrorMessage(null);

      const isAllowedMime = (SUPPORTED_UPLOAD_MIME_TYPES as ReadonlyArray<string>).includes(
        selected.type
      );
      if (!isAllowedMime && !hasAllowedVideoExtension(selected.name)) {
        setErrorMessage("Unsupported file format. Please select an MP4, MOV, or WebM video.");
        setPhase("error");
        return;
      }

      if (selected.size <= 0) {
        setErrorMessage("The selected file is empty.");
        setPhase("error");
        return;
      }

      if (selected.size > maxUploadBytes) {
        setErrorMessage(
          `File size (${formatBytes(selected.size)}) exceeds the ${formatBytes(maxUploadBytes, 0)} upload limit.`
        );
        setPhase("error");
        return;
      }

      setFile(selected);
      setTitle(sanitizeTitleFromFilename(selected.name));
      setDescription("");
      setBytesUploaded(0);
      setSpeedBytesPerSec(0);
      setPhase("selected");
      probeLocalFile(selected);
    },
    [maxUploadBytes, probeLocalFile]
  );

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
    };
  }, []);

  const resolveMimeType = (selected: File): "video/mp4" | "video/quicktime" | "video/webm" => {
    if (selected.type === "video/quicktime") return "video/quicktime";
    if (selected.type === "video/webm") return "video/webm";
    const lower = selected.name.toLowerCase();
    if (lower.endsWith(".mov")) return "video/quicktime";
    if (lower.endsWith(".webm")) return "video/webm";
    return "video/mp4";
  };

  const uploadChunk = (
    url: string,
    formData: FormData,
    headers: Record<string, string>,
    baseBytes: number,
    startedAtMs: number
  ): Promise<CloudinaryUploadResponse> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;

      xhr.open("POST", url, true);
      for (const [k, v] of Object.entries(headers)) {
        xhr.setRequestHeader(k, v);
      }

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        const totalSent = baseBytes + event.loaded;
        setBytesUploaded(totalSent);
        const elapsedSec = Math.max(0.25, (Date.now() - startedAtMs) / 1000);
        setSpeedBytesPerSec(totalSent / elapsedSec);
      };

      xhr.onload = () => {
        xhrRef.current = null;
        let json: CloudinaryUploadResponse = { public_id: "" };
        try {
          json = JSON.parse(xhr.responseText) as CloudinaryUploadResponse;
        } catch {
          // handled below
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(json);
        } else {
          reject(
            new Error(
              json.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`
            )
          );
        }
      };

      xhr.onerror = () => {
        xhrRef.current = null;
        reject(new Error("Network error while uploading to Cloudinary."));
      };

      xhr.onabort = () => {
        xhrRef.current = null;
        reject(new Error("UPLOAD_ABORTED"));
      };

      xhr.send(formData);
    });
  };

  const handleStartUpload = async () => {
    if (!file || !readyToUpload) return;
    if (title.trim().length < 2) {
      setErrorMessage("Video title must be at least 2 characters.");
      return;
    }

    cancelledRef.current = false;
    setErrorMessage(null);
    setBytesUploaded(0);
    setSpeedBytesPerSec(0);

    try {
      // 1. Request short-lived Cloudinary signature from server
      setPhase("signing");
      const mimeType = resolveMimeType(file);

      const signRes = await fetch("/api/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          mimeType,
          fileSizeBytes: file.size,
        }),
      });

      const signJson = (await signRes.json()) as SignedPayload & { error?: string };
      if (!signRes.ok) {
        throw new Error(signJson.error || "Failed to authorize upload.");
      }

      if (cancelledRef.current) {
        setPhase("cancelled");
        return;
      }

      // 2. Upload directly to Cloudinary (chunked when > chunkSizeBytes)
      setPhase("uploading");
      const startedAtMs = Date.now();
      const chunkSize = signJson.chunkSizeBytes;
      const totalSize = file.size;
      const uniqueUploadId = `cf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      let uploadResult: CloudinaryUploadResponse = { public_id: signJson.publicId };

      if (totalSize <= chunkSize) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("api_key", signJson.apiKey);
        fd.append("timestamp", String(signJson.timestamp));
        fd.append("signature", signJson.signature);
        fd.append("public_id", signJson.publicId);
        fd.append("type", signJson.type);
        fd.append("allowed_formats", signJson.allowedFormats);

        uploadResult = await uploadChunk(signJson.uploadUrl, fd, {}, 0, startedAtMs);
      } else {
        for (let start = 0; start < totalSize; start += chunkSize) {
          if (cancelledRef.current) {
            setPhase("cancelled");
            return;
          }
          const end = Math.min(start + chunkSize, totalSize);
          const chunk = file.slice(start, end);

          const fd = new FormData();
          fd.append("file", chunk, file.name);
          fd.append("api_key", signJson.apiKey);
          fd.append("timestamp", String(signJson.timestamp));
          fd.append("signature", signJson.signature);
          fd.append("public_id", signJson.publicId);
          fd.append("type", signJson.type);
          fd.append("allowed_formats", signJson.allowedFormats);

          uploadResult = await uploadChunk(
            signJson.uploadUrl,
            fd,
            {
              "X-Unique-Upload-Id": uniqueUploadId,
              "Content-Range": `bytes ${start}-${end - 1}/${totalSize}`,
            },
            start,
            startedAtMs
          );
          setBytesUploaded(end);
        }
      }

      // 3. Register and verify uploaded asset server-side in PostgreSQL
      setPhase("verifying");
      const createRes = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          originalFilename: file.name,
          mimeType,
          cloudinaryPublicId: uploadResult.public_id || signJson.publicId,
          cloudinaryAssetId: uploadResult.asset_id ?? null,
        }),
      });

      const createJson = (await createRes.json()) as {
        video?: { id: string; title: string };
        error?: string;
      };

      if (!createRes.ok || !createJson.video) {
        throw new Error(createJson.error || "Failed to register video in database.");
      }

      setPhase("done");
      toast.success("Video uploaded and verified", {
        description: createJson.video.title,
      });
      router.push(`/videos/${createJson.video.id}`);
      router.refresh();
    } catch (error) {
      if (error instanceof Error && error.message === "UPLOAD_ABORTED") {
        setPhase("cancelled");
        toast.info("Upload cancelled");
        return;
      }
      const message = error instanceof Error ? error.message : "Upload failed.";
      setErrorMessage(message);
      setPhase("error");
      toast.error(message);
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    if (xhrRef.current) {
      xhrRef.current.abort();
    } else {
      setPhase("cancelled");
    }
  };

  const handleReset = () => {
    xhrRef.current?.abort();
    setFile(null);
    setLocalMeta({ duration: null, width: null, height: null });
    setTitle("");
    setDescription("");
    setBytesUploaded(0);
    setSpeedBytesPerSec(0);
    setErrorMessage(null);
    setPhase("idle");
    if (inputRef.current) inputRef.current.value = "";
  };

  const progressPercent =
    file && file.size > 0
      ? Math.min(100, Math.round((bytesUploaded / file.size) * 100))
      : 0;
  const remainingBytes = file ? Math.max(0, file.size - bytesUploaded) : 0;
  const etaSeconds =
    speedBytesPerSec > 0 ? Math.ceil(remainingBytes / speedBytesPerSec) : null;
  const isBusy = phase === "signing" || phase === "uploading" || phase === "verifying";

  return (
    <div className="space-y-5">
      {/* Drop Zone */}
      {!file && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFilePick(e.dataTransfer.files?.[0] ?? null);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={cn(
            "studio-card group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-20 text-center transition-all",
            dragActive
              ? "border-[#3b82f6] bg-[#3b82f6]/[0.07]"
              : "border-white/[0.12] hover:border-white/[0.22] hover:bg-[#111116]"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
          />

          <div
            className={cn(
              "mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border transition-all",
              dragActive
                ? "border-[#3b82f6]/50 bg-[#3b82f6]/15 text-[#93c5fd]"
                : "border-white/[0.1] bg-[#14141b] text-[#a1a1aa] group-hover:border-white/[0.2] group-hover:text-[#f4f4f5]"
            )}
          >
            <Upload className="h-6 w-6" />
          </div>

          <h2 className="text-base font-semibold text-[#f4f4f5]">
            Drop your video here, or click to browse
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-[#a1a1aa]">
            Streams directly to Cloudinary using a server-signed authenticated upload.
            Files never pass through Next.js API request bodies.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-[#71717a]">
            <Badge variant="neutral">MP4</Badge>
            <Badge variant="neutral">MOV</Badge>
            <Badge variant="neutral">WebM</Badge>
            <span className="px-1 text-[#52525b]">·</span>
            <span>Max {formatBytes(maxUploadBytes, 0)}</span>
          </div>
        </div>
      )}

      {/* Selected File Card + Metadata + Live Progress */}
      {file && (
        <div className="studio-card overflow-hidden rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] bg-[#101015] p-5">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3b82f6]/25 bg-[#3b82f6]/10 text-[#60a5fa]">
                <FileVideo className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#f4f4f5]">
                  {file.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#a1a1aa] tabular-nums">
                  <span>{formatBytes(file.size)}</span>
                  {localMeta.width && localMeta.height && (
                    <span>
                      {localMeta.width}×{localMeta.height}
                    </span>
                  )}
                  {localMeta.duration !== null && (
                    <span>{formatDuration(localMeta.duration)}</span>
                  )}
                  <span className="text-[#71717a]">{resolveMimeType(file)}</span>
                </div>
              </div>
            </div>

            {!isBusy && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5] cursor-pointer"
                aria-label="Remove selected file"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="space-y-5 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="video-title"
                  className="mb-1.5 block text-xs font-medium text-[#d4d4d8]"
                >
                  Video title
                </label>
                <Input
                  id="video-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={isBusy}
                  placeholder="Product demo walkthrough"
                  maxLength={120}
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="video-desc"
                  className="mb-1.5 block text-xs font-medium text-[#d4d4d8]"
                >
                  Notes <span className="text-[#71717a]">(optional)</span>
                </label>
                <Input
                  id="video-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={isBusy}
                  placeholder="Add context for your workspace library"
                  maxLength={1000}
                />
              </div>
            </div>

            {/* Progress Panel */}
            {(isBusy || phase === "done" || phase === "cancelled") && (
              <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0e] p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-[#f4f4f5]">
                    {phase === "signing" && (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#60a5fa]" />
                        Generating secure upload signature…
                      </>
                    )}
                    {phase === "uploading" && (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#60a5fa]" />
                        Uploading directly to Cloudinary…
                      </>
                    )}
                    {phase === "verifying" && (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 animate-pulse text-[#60a5fa]" />
                        Verifying asset metadata & saving record…
                      </>
                    )}
                    {phase === "done" && (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#10b981]" />
                        Complete — opening video workspace…
                      </>
                    )}
                    {phase === "cancelled" && (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 text-[#f59e0b]" />
                        Upload cancelled
                      </>
                    )}
                  </span>

                  <span className="font-mono text-[11px] tabular-nums text-[#a1a1aa]">
                    {phase === "verifying" || phase === "done" ? "100%" : `${progressPercent}%`}
                  </span>
                </div>

                <Progress
                  value={phase === "verifying" || phase === "done" ? 100 : progressPercent}
                  className="mt-3"
                  barClassName={
                    phase === "done"
                      ? "bg-[#10b981]"
                      : phase === "cancelled"
                        ? "bg-[#f59e0b]"
                        : "bg-[#3b82f6]"
                  }
                />

                {phase === "uploading" && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#71717a] tabular-nums">
                    <span>
                      {formatBytes(bytesUploaded)} / {formatBytes(file.size)}
                    </span>
                    <span>
                      {speedBytesPerSec > 0 ? `${formatBytes(speedBytesPerSec)}/s` : "measuring…"}
                      {etaSeconds !== null ? ` · ~${formatDuration(etaSeconds)} left` : ""}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#71717a]">
                <Film className="h-3.5 w-3.5 text-[#60a5fa]" />
                Authenticated delivery · workspace-scoped
              </div>

              <div className="flex items-center gap-2.5">
                {isBusy ? (
                  <Button variant="outline" size="sm" onClick={handleCancel}>
                    <X className="h-3.5 w-3.5" />
                    Cancel Upload
                  </Button>
                ) : (
                  <>
                    {(phase === "cancelled" || phase === "error") && (
                      <Button variant="outline" size="sm" onClick={handleReset}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Choose Another
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={handleStartUpload}
                      disabled={!readyToUpload || phase === "done"}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {phase === "error" || phase === "cancelled"
                        ? "Retry Upload"
                        : "Start Signed Upload"}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/[0.08] p-4 text-xs text-[#fca5a5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#fecaca]">Upload error</p>
            <p className="mt-0.5 leading-relaxed">{errorMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
}
