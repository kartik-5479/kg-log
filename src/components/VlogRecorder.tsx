"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  RefreshCw,
  UploadCloud,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type DurationOption = 3 | 5 | 8;

interface FocusPoint {
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  key: number;
}

interface ZoomRange {
  min: number;
  max: number;
  step: number;
}

interface VlogRecorderProps {
  userEmail: string;
  openSignal?: number;
  onUploadSuccess?: () => void;
}

const DEFAULT_ZOOM_RANGE: ZoomRange = {
  min: 1,
  max: 3,
  step: 0.5,
};

export default function VlogRecorder({
  userEmail,
  openSignal,
  onUploadSuccess,
}: VlogRecorderProps) {
  const supabase = useMemo(() => createClient(), []);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const focusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    "environment"
  );
  const [duration, setDuration] = useState<DurationOption>(3);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [focusPoint, setFocusPoint] = useState<FocusPoint | null>(null);

  // Zoom State
  const [zoom, setZoom] = useState(1);
  const [zoomRange, setZoomRange] = useState<ZoomRange>(DEFAULT_ZOOM_RANGE);
  const [hardwareZoomSupported, setHardwareZoomSupported] = useState(false);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Trigger camera open when "Tap to shoot" or bottom dock Camera button is tapped
  useEffect(() => {
    if (openSignal && openSignal > 0) {
      setSuccessMsg(null);
      setIsCameraOpen(true);
    }
  }, [openSignal]);

  const stopCameraStream = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (focusTimeoutRef.current) {
      clearTimeout(focusTimeoutRef.current);
      focusTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setFocusPoint(null);
    setZoom(1);
    setHardwareZoomSupported(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "user" | "environment") => {
      setErrorMsg(null);
      setCameraReady(false);
      setZoom(1);
      stopCameraStream();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: true,
        });

        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          if (typeof videoTrack.getCapabilities === "function") {
            const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              focusMode?: string[];
              zoom?: { min?: number; max?: number; step?: number };
            };

            if (caps.focusMode?.includes("continuous")) {
              await videoTrack
                .applyConstraints({
                  advanced: [
                    { focusMode: "continuous" } as MediaTrackConstraintSet,
                  ],
                })
                .catch(() => {});
            }

            if (
              caps.zoom &&
              typeof caps.zoom.min === "number" &&
              typeof caps.zoom.max === "number" &&
              caps.zoom.max > caps.zoom.min
            ) {
              const minZ = Math.max(1, caps.zoom.min);
              const maxZ = Math.min(4, caps.zoom.max);
              const stepZ =
                typeof caps.zoom.step === "number" && caps.zoom.step > 0
                  ? Math.max(0.25, caps.zoom.step)
                  : 0.5;
              setZoomRange({ min: minZ, max: maxZ, step: stepZ });
              setZoom(minZ);
              setHardwareZoomSupported(true);
            } else {
              setZoomRange(DEFAULT_ZOOM_RANGE);
              setZoom(1);
              setHardwareZoomSupported(false);
            }
          }
        }

        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          await videoPreviewRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setErrorMsg(
          "Camera or microphone access was blocked. Allow permissions in your browser bar and try again."
        );
      }
    },
    [stopCameraStream]
  );

  const applyZoomLevel = async (targetZoom: number) => {
    const clamped = Number(
      Math.max(zoomRange.min, Math.min(zoomRange.max, targetZoom)).toFixed(2)
    );
    setZoom(clamped);

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (
      hardwareZoomSupported &&
      videoTrack &&
      typeof videoTrack.applyConstraints === "function"
    ) {
      await videoTrack
        .applyConstraints({
          advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
        })
        .catch(() => {});
    }
  };

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    applyZoomLevel(zoom + 0.5);
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    applyZoomLevel(zoom - 0.5);
  };

  useEffect(() => {
    if (isCameraOpen && !recordedBlob) {
      startCamera(facingMode);
    }
    return () => {
      if (!isCameraOpen) stopCameraStream();
    };
  }, [isCameraOpen, facingMode, recordedBlob, startCamera, stopCameraStream]);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl, stopCameraStream]);

  // Mobile Tap-to-Focus Handler
  const handleTapToFocus = async (
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ) => {
    if (!cameraReady || recordedUrl || !streamRef.current) return;

    const rect = e.currentTarget.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ("touches" in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ("clientX" in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    setFocusPoint({
      x: relX * 100,
      y: relY * 100,
      key: Date.now(),
    });

    if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current);
    focusTimeoutRef.current = setTimeout(() => {
      setFocusPoint(null);
    }, 1200);

    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack || typeof videoTrack.applyConstraints !== "function") return;

    try {
      const normalizedX = facingMode === "user" ? 1 - relX : relX;
      const caps = (
        typeof videoTrack.getCapabilities === "function"
          ? videoTrack.getCapabilities()
          : {}
      ) as MediaTrackCapabilities & { focusMode?: string[] };

      const advancedConstraints: Record<string, unknown>[] = [];

      if (caps.focusMode?.includes("single-shot")) {
        advancedConstraints.push({
          focusMode: "single-shot",
          pointsOfInterest: [{ x: normalizedX, y: relY }],
        });
      } else if (caps.focusMode?.includes("continuous")) {
        advancedConstraints.push({
          focusMode: "continuous",
          pointsOfInterest: [{ x: normalizedX, y: relY }],
        });
      } else {
        advancedConstraints.push({
          pointsOfInterest: [{ x: normalizedX, y: relY }],
        });
      }

      await videoTrack.applyConstraints({
        advanced: advancedConstraints as MediaTrackConstraintSet[],
      });
    } catch {
      // Some front-facing or desktop cameras ignore pointsOfInterest; reticle still gives clean feedback
    }
  };

  const getSafeMimeType = (): string => {
    if (typeof MediaRecorder === "undefined") return "";
    const candidates = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=h264,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return "";
  };

  const stopRecording = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = () => {
    if (!streamRef.current || isRecording || !cameraReady) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    chunksRef.current = [];
    setElapsedMs(0);

    try {
      const mimeType = getSafeMimeType();
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: 1_150_000,
        audioBitsPerSecond: 64_000,
      };
      if (mimeType) {
        options.mimeType = mimeType;
      }

      const recorder = new MediaRecorder(streamRef.current, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || "video/webm";
        const blob = new Blob(chunksRef.current, { type: finalType });

        if (blob.size < 1024) {
          setErrorMsg(
            "Recorded clip was empty (0 KB). Make sure your camera isn't in use by another app and try again."
          );
          return;
        }

        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(url);
        stopCameraStream();
      };

      recorder.start();
      setIsRecording(true);

      const startTime = Date.now();
      const maxMs = duration * 1000;

      timerIntervalRef.current = setInterval(() => {
        const currentElapsed = Date.now() - startTime;
        if (currentElapsed >= maxMs) {
          setElapsedMs(maxMs);
          stopRecording();
        } else {
          setElapsedMs(currentElapsed);
        }
      }, 50);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not start recording."
      );
      setIsRecording(false);
    }
  };

  const handleRetake = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setElapsedMs(0);
    setCaption("");
    setErrorMsg(null);
  };

  const handleCloseCamera = () => {
    stopRecording();
    stopCameraStream();
    handleRetake();
    setIsCameraOpen(false);
  };

  const handleUpload = async () => {
    if (!recordedBlob || uploading) return;
    setUploading(true);
    setErrorMsg(null);

    const timeoutId = setTimeout(() => {
      setUploading(false);
      setErrorMsg(
        "Upload timed out after 15s. Please check your connection and try again."
      );
    }, 15000);

    try {
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (userErr || !user) {
        throw new Error("Session expired. Please sign out and sign in again.");
      }

      const isMp4 = recordedBlob.type.includes("mp4");
      const ext = isMp4 ? "mp4" : "webm";
      const fileName = `${user.id}/${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("vlogs")
        .upload(fileName, recordedBlob, {
          contentType: isMp4 ? "video/mp4" : "video/webm",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Storage error: ${uploadError.message}`);
      }

      const { error: dbError } = await supabase.from("vlogs").insert({
        user_email: userEmail,
        video_path: fileName,
        duration_sec: duration,
        caption: caption.trim() || null,
      });

      if (dbError) {
        throw new Error(`Database error: ${dbError.message}`);
      }

      clearTimeout(timeoutId);
      setUploading(false);
      setSuccessMsg("Mini-vlog posted to your shared timeline!");
      handleCloseCamera();
      onUploadSuccess?.();
    } catch (err) {
      clearTimeout(timeoutId);
      setUploading(false);
      setErrorMsg(
        err instanceof Error ? err.message : "Upload failed. Please try again."
      );
    }
  };

  const progressPercent = Math.min(100, (elapsedMs / (duration * 1000)) * 100);
  const fileSizeKb = recordedBlob ? Math.round(recordedBlob.size / 1024) : 0;

  // Apply CSS scale when hardware zoom isn't available on the current camera track
  const visualScale = !hardwareZoomSupported && !recordedUrl ? zoom : 1;
  const mirrorClass = facingMode === "user" ? "scale-x-[-1]" : "";

  if (!isCameraOpen) {
    if (!successMsg) return null;
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="w-full flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto rounded-3xl border border-[#5B8DEF]/40 bg-[#141318] p-4 shadow-2xl">
      {/* Top Camera Bar */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isRecording ? "bg-rose-500 animate-ping" : "bg-emerald-400"
            }`}
          />
          <span className="text-xs font-medium text-zinc-300">
            {recordedBlob
              ? `Preview • ${fileSizeKb} KB`
              : isRecording
              ? `Recording (${(elapsedMs / 1000).toFixed(1)}s / ${duration}s)`
              : cameraReady
              ? "Tap screen to focus"
              : "Starting camera..."}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!recordedBlob && !isRecording && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) =>
                  prev === "user" ? "environment" : "user"
                )
              }
              aria-label="Flip camera"
              className="rounded-xl border border-white/10 bg-[#1C1B22] p-2 text-zinc-300 hover:bg-white/10 transition cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCloseCamera}
            aria-label="Close camera"
            className="rounded-xl border border-white/10 bg-[#1C1B22] p-2 text-zinc-300 hover:bg-white/10 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3:4 Vertical Viewport with Tap-to-Focus & Zoom Controls */}
      <div
        onClick={handleTapToFocus}
        className="relative aspect-3/4 w-full overflow-hidden rounded-2xl bg-black border border-white/10 select-none"
      >
        {recordedUrl ? (
          <video
            key={recordedUrl}
            src={recordedUrl}
            autoPlay
            loop
            playsInline
            onClick={(e) => {
              e.stopPropagation();
              const vid = e.currentTarget;
              if (vid.paused) vid.play();
              else vid.pause();
            }}
            style={{
              transform: `${facingMode === "user" ? "scaleX(-1)" : ""}`,
            }}
            className="h-full w-full object-cover cursor-pointer"
          />
        ) : (
          <video
            ref={videoPreviewRef}
            autoPlay
            muted
            playsInline
            style={{
              transform: `${
                facingMode === "user" ? "scaleX(-1) " : ""
              }scale(${visualScale})`,
            }}
            className={`h-full w-full object-cover cursor-crosshair transition-transform duration-150 ${mirrorClass}`}
          />
        )}

        {/* Mobile Tap-to-Focus Reticle Square */}
        {focusPoint && !recordedUrl && (
          <div
            key={focusPoint.key}
            style={{
              left: `${focusPoint.x}%`,
              top: `${focusPoint.y}%`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-16 w-16 rounded-xl border-2 border-amber-300 shadow-[0_0_15px_rgba(252,211,77,0.6)] animate-ping"
          />
        )}
        {focusPoint && !recordedUrl && (
          <div
            style={{
              left: `${focusPoint.x}%`,
              top: `${focusPoint.y}%`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-14 w-14 rounded-xl border-2 border-amber-300/90 transition-transform duration-150"
          />
        )}

        {/* Progress Bar Overlay */}
        {isRecording && (
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-white/20">
            <div
              style={{ width: `${progressPercent}%` }}
              className="h-full bg-amber-400 transition-all duration-75"
            />
          </div>
        )}

        {/* Zoom Presets (1x, 2x, 3x) + Fine Step Controls on Live Camera */}
        {!recordedUrl && cameraReady && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 flex items-center gap-1 rounded-full border border-white/15 bg-black/70 px-2 py-1 backdrop-blur-md shadow-lg"
          >
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= zoomRange.min}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
            >
              <ZoomOut className="h-3 w-3" />
            </button>

            {([1, 2, 3] as const)
              .filter(
                (preset) => preset >= zoomRange.min && preset <= zoomRange.max
              )
              .map((preset) => {
                const isActive = Math.abs(zoom - preset) < 0.15;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      applyZoomLevel(preset);
                    }}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      isActive
                        ? "bg-[#FFF2B2] text-zinc-950 shadow-xs"
                        : "text-zinc-200 hover:bg-white/10"
                    }`}
                  >
                    {preset}x
                  </button>
                );
              })}

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= zoomRange.max}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
          </div>
        )}

        {recordedUrl && (
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] text-zinc-300 backdrop-blur-sm">
            Tap video to pause/play
          </span>
        )}
      </div>

      {/* Controls Below Viewport */}
      {!recordedBlob ? (
        <div className="mt-4 flex flex-col items-center gap-4">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#1C1B22] p-1">
            {([3, 5, 8] as DurationOption[]).map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={isRecording}
                onClick={() => setDuration(sec)}
                className={`rounded-full px-4 py-1 text-xs font-semibold transition cursor-pointer ${
                  duration === sec
                    ? "bg-[#5B8DEF] text-white shadow"
                    : "text-zinc-400 hover:text-white"
                } disabled:opacity-50`}
              >
                {sec}s
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!cameraReady}
            onClick={isRecording ? stopRecording : startRecording}
            aria-label={isRecording ? "Stop recording" : "Start recording"}
            className={`relative flex h-18 w-18 items-center justify-center rounded-full border-4 transition-transform active:scale-95 cursor-pointer disabled:opacity-40 ${
              isRecording
                ? "border-rose-500 bg-rose-500/20 scale-105"
                : "border-amber-300/80 bg-[#1C1B22] hover:scale-105"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Shutter"
              className={`h-12 w-12 rounded-full object-cover transition-transform ${
                isRecording ? "animate-spin" : ""
              }`}
            />
          </button>
          <p className="text-[11px] text-zinc-500">
            {isRecording
              ? "Tap flower to finish early"
              : `Tap the flower to record a ${duration}s moment`}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <input
            type="text"
            maxLength={80}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add a quick note (optional)..."
            className="w-full rounded-xl border border-white/10 bg-[#1C1B22] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#5B8DEF]"
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={uploading}
              onClick={handleRetake}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1C1B22] py-3 text-xs font-semibold text-zinc-300 hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Retake
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={handleUpload}
              className="flex flex-2 items-center justify-center gap-2 rounded-xl bg-[#5B8DEF] py-3 text-xs font-semibold text-white shadow-lg hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Posting...
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  Post to K&amp;G Log
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
