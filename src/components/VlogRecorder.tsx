"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Camera,
  RefreshCw,
  UploadCloud,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type DurationOption = 3 | 5 | 8;

interface VlogRecorderProps {
  userEmail: string;
  onUploadSuccess?: () => void;
}

export default function VlogRecorder({
  userEmail,
  onUploadSuccess,
}: VlogRecorderProps) {
  const supabase = createClient();

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [duration, setDuration] = useState<DurationOption>(5);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "user" | "environment") => {
      setErrorMsg(null);
      setCameraReady(false);
      stopCameraStream();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: true,
        });

        streamRef.current = stream;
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

  const getSafeMimeType = (): string => {
    if (typeof MediaRecorder === "undefined") return "";
    // Prefer VP8 or standard webm/mp4 over VP9 (VP9 often outputs blank frames on Windows hardware encoders)
    const candidates = [
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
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
        videoBitsPerSecond: 750_000,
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
            "Recorded clip was empty (0 KB). Make sure your webcam isn't in use by another app and try again."
          );
          return;
        }

        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(url);
        stopCameraStream();
      };

      // Omit timeslice argument so Chrome writes a clean single container header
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

    // Timeout guard so the button can never hang forever
    const timeoutId = setTimeout(() => {
      setUploading(false);
      setErrorMsg(
        "Upload timed out after 15s. Check that you ran the SQL script in Supabase to create the 'vlogs' bucket and table."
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

      // 1. Upload video to private 'vlogs' bucket
      const { error: uploadError } = await supabase.storage
        .from("vlogs")
        .upload(fileName, recordedBlob, {
          contentType: isMp4 ? "video/mp4" : "video/webm",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Storage error: ${uploadError.message}`);
      }

      // 2. Save metadata row in 'vlogs' table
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

  if (!isCameraOpen) {
    return (
      <div className="w-full max-w-md mx-auto flex flex-col items-center gap-3">
        {successMsg && (
          <div className="w-full flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setSuccessMsg(null);
            setIsCameraOpen(true);
          }}
          className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-linear-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-6 py-4 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(124,58,237,0.35)] hover:brightness-110 transition cursor-pointer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt=""
            className="h-7 w-7 rounded-lg object-cover border border-white/20 transition-transform group-hover:rotate-12"
          />
          <span>Record Hourly Clip ({duration}s)</span>
          <Camera className="h-4 w-4 opacity-80" />
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto rounded-3xl border border-white/10 bg-[#141318] p-4 shadow-2xl">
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
              ? "Logus Camera Ready"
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

      {/* 3:4 Vertical Viewport */}
      <div className="relative aspect-3/4 w-full overflow-hidden rounded-2xl bg-black border border-white/10">
        {recordedUrl ? (
          <video
            key={recordedUrl}
            src={recordedUrl}
            autoPlay
            loop
            playsInline
            onClick={(e) => {
              const vid = e.currentTarget;
              if (vid.paused) vid.play();
              else vid.pause();
            }}
            className={`h-full w-full object-cover cursor-pointer ${
              facingMode === "user" ? "-scale-x-100" : ""
            }`}
          />
        ) : (
          <video
            ref={videoPreviewRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover ${
              facingMode === "user" ? "-scale-x-100" : ""
            }`}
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
                    ? "bg-violet-600 text-white shadow"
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
            className="w-full rounded-xl border border-white/10 bg-[#1C1B22] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-500"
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
              className="flex flex-2 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] py-3 text-xs font-semibold text-white shadow-lg hover:brightness-110 transition cursor-pointer disabled:opacity-60"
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