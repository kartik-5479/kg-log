"use client";

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Sparkles,
  Bell,
  BellRing,
  Heart,
  MessageCircle,
  Send,
  Camera,
  ChevronDown,
  Download,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { subscribeToWebPush } from "@/lib/pushClient";

export interface VlogComment {
  id: string;
  sender: string;
  text: string;
  created_at: string;
}

interface VlogItem {
  id: string;
  user_email: string;
  video_path: string;
  duration_sec: number;
  caption: string | null;
  recorded_at: string;
  reactions?: Record<string, string>;
  comments?: VlogComment[];
  signedUrl?: string;
}

interface VlogTimelineProps {
  refreshTrigger: number;
  currentUserEmail: string;
  onOpenCamera?: () => void;
}

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

// Signed URLs expire in 3600s; refresh after 45 minutes to stay well ahead of expiry
const SIGNED_URL_TTL_MS = 3600 * 1000;
const SIGNED_URL_CACHE_WINDOW_MS = 45 * 60 * 1000;
const signedUrlCache = new Map<string, CachedSignedUrl>();

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function ViewportVlogVideo({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [shouldPreload, setShouldPreload] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      videoRef.current?.play().catch(() => {});
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldPreload(true);
            el.play().catch(() => {});
          } else {
            el.pause();
          }
        }
      },
      {
        rootMargin: "120px 0px",
        threshold: 0.15,
      }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      src={src}
      muted
      loop
      playsInline
      preload={shouldPreload ? "auto" : "metadata"}
      onLoadedMetadata={(e) => {
        if (e.currentTarget.currentTime === 0) {
          e.currentTarget.currentTime = 0.05;
        }
      }}
      className="h-full w-full object-cover"
    />
  );
}

export default function VlogTimeline({
  refreshTrigger,
  currentUserEmail,
  onOpenCamera,
}: VlogTimelineProps) {
  const supabase = useMemo(() => createClient(), []);

  const [vlogs, setVlogs] = useState<VlogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [streakDays, setStreakDays] = useState(0);

  const todayStr = useMemo(() => toLocalDateKey(new Date()), []);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Story Recap, Deletion, Download & Comment Sheet State
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyIndex, setStoryIndex] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [activeCommentVlogId, setActiveCommentVlogId] = useState<string | null>(
    null
  );
  const [commentDraft, setCommentDraft] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  // Realtime Banner & Browser Notification State
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");

  const getSenderProfile = useCallback((email: string) => {
    const lower = email.toLowerCase();
    if (lower.includes("kartik")) {
      return {
        key: "kartik",
        name: "Kartik",
        initial: "K",
        avatarBg: "bg-[#5B8DEF] text-white",
      };
    }
    if (lower.includes("gawan") || lower.startsWith("g")) {
      return {
        key: "gawan",
        name: "Gawandeep kaur",
        initial: "G",
        avatarBg: "bg-[#F97316] text-white",
      };
    }
    const prefix = email.split("@")[0];
    const formatted = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    return {
      key: prefix.toLowerCase(),
      name: formatted,
      initial: formatted.charAt(0),
      avatarBg: "bg-violet-500 text-white",
    };
  }, []);

  const fetchStreak = useCallback(async () => {
    const { data, error } = await supabase
      .from("vlogs")
      .select("recorded_at, user_email")
      .order("recorded_at", { ascending: false });

    if (error || !data || data.length === 0) {
      setStreakDays(0);
      return;
    }

    const dayActivity = new Map<string, { kartik: boolean; gawan: boolean }>();

    for (const row of data as { recorded_at: string; user_email: string }[]) {
      const parsed = new Date(row.recorded_at);
      if (Number.isNaN(parsed.getTime())) continue;

      const dateKey = toLocalDateKey(parsed);
      const entry = dayActivity.get(dateKey) ?? {
        kartik: false,
        gawan: false,
      };
      const senderKey = getSenderProfile(row.user_email).key;

      if (senderKey === "kartik") entry.kartik = true;
      if (senderKey === "gawan") entry.gawan = true;

      dayActivity.set(dateKey, entry);
    }

    const isMutualDay = (dateKey: string) => {
      const entry = dayActivity.get(dateKey);
      return Boolean(entry?.kartik && entry?.gawan);
    };

    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const yesterdayDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1
    );
    const yesterdayKey = toLocalDateKey(yesterdayDate);

    let anchorDate: Date | null = null;
    if (isMutualDay(todayKey)) {
      anchorDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (isMutualDay(yesterdayKey)) {
      anchorDate = yesterdayDate;
    }

    if (!anchorDate) {
      setStreakDays(0);
      return;
    }

    let count = 0;
    const cursor = new Date(anchorDate);
    while (isMutualDay(toLocalDateKey(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    setStreakDays(count);
  }, [supabase, getSenderProfile]);

  const getCachedOrCreateSignedUrl = useCallback(
    async (videoPath: string): Promise<string | undefined> => {
      const now = Date.now();
      const cached = signedUrlCache.get(videoPath);
      if (cached && cached.expiresAt > now) {
        return cached.url;
      }

      const { data: signed } = await supabase.storage
        .from("vlogs")
        .createSignedUrl(videoPath, SIGNED_URL_TTL_MS / 1000);

      if (signed?.signedUrl) {
        signedUrlCache.set(videoPath, {
          url: signed.signedUrl,
          expiresAt: now + SIGNED_URL_CACHE_WINDOW_MS,
        });
        return signed.signedUrl;
      }

      return undefined;
    },
    [supabase]
  );

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
    } else {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const requestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;

    const result = await subscribeToWebPush();
    setNotifPermission(Notification.permission);

    if (result.ok) {
      setLiveAlert("Hourly push alerts enabled for this device!");
      if (Notification.permission === "granted") {
        new Notification("K&G Log Alerts Active", {
          body: "You'll receive hourly reminders even when the app is closed!",
          icon: "/logo.png",
        });
      }
      return;
    }

    if (result.reason === "unsupported") {
      setLiveAlert(
        "Push not supported here. On iPhone, Add to Home Screen in Safari first."
      );
    } else if (result.reason === "denied") {
      setLiveAlert(
        "Notifications are blocked. Enable them in your browser/phone settings."
      );
    } else if (result.reason === "missing_vapid") {
      setLiveAlert(
        "Missing NEXT_PUBLIC_VAPID_PUBLIC_KEY in Vercel. Add it and redeploy."
      );
    } else if (result.reason === "dismissed") {
      setLiveAlert("Permission prompt was dismissed. Tap the bell again to allow.");
    } else {
      setLiveAlert(
        `Push setup failed${result.detail ? ` (${result.detail})` : ""}.`
      );
    }
  };

  const currentUserProfile = useMemo(
    () => getSenderProfile(currentUserEmail),
    [currentUserEmail, getSenderProfile]
  );

  const fetchVlogsForDate = useCallback(async () => {
    setLoading(true);

    const [year, month, day] = selectedDate.split("-").map(Number);
    const startOfDay = new Date(year, month - 1, day, 0, 0, 0, 0);
    const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999);

    const { data, error } = await supabase
      .from("vlogs")
      .select("*")
      .gte("recorded_at", startOfDay.toISOString())
      .lte("recorded_at", endOfDay.toISOString())
      .order("recorded_at", { ascending: true });

    if (error || !data) {
      setVlogs([]);
      setLoading(false);
      return;
    }

    const withUrls = await Promise.all(
      data.map(async (item: VlogItem) => {
        const signedUrl = await getCachedOrCreateSignedUrl(item.video_path);
        return {
          ...item,
          reactions: item.reactions || {},
          comments: Array.isArray(item.comments) ? item.comments : [],
          signedUrl,
        };
      })
    );

    setVlogs(withUrls);
    setLoading(false);
  }, [supabase, selectedDate, getCachedOrCreateSignedUrl]);

  useEffect(() => {
    fetchVlogsForDate();
    fetchStreak();
  }, [fetchVlogsForDate, fetchStreak, refreshTrigger]);

  // Realtime INSERT & UPDATE listener
  useEffect(() => {
    const channel = supabase
      .channel("kg-vlogs-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "vlogs" },
        async (payload) => {
          const newClip = payload.new as VlogItem;
          fetchStreak();

          const isFromPartner =
            newClip.user_email.toLowerCase() !== currentUserEmail.toLowerCase();

          if (isFromPartner) {
            const partner = getSenderProfile(newClip.user_email);
            const msg = `${partner.name} just posted a ${newClip.duration_sec}s clip!`;
            setLiveAlert(msg);

            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              new Notification("K&G Log", {
                body: newClip.caption ? `${msg} "${newClip.caption}"` : msg,
                icon: "/logo.png",
              });
            }
          }

          const clipDateStr = toLocalDateKey(new Date(newClip.recorded_at));

          if (clipDateStr === selectedDate) {
            const signedUrl = await getCachedOrCreateSignedUrl(
              newClip.video_path
            );

            setVlogs((prev) => {
              if (prev.some((v) => v.id === newClip.id)) return prev;
              return [
                ...prev,
                {
                  ...newClip,
                  reactions: newClip.reactions || {},
                  comments: Array.isArray(newClip.comments)
                    ? newClip.comments
                    : [],
                  signedUrl,
                },
              ];
            });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "vlogs" },
        (payload) => {
          const updated = payload.new as VlogItem;
          setVlogs((prev) =>
            prev.map((item) =>
              item.id === updated.id
                ? {
                    ...item,
                    reactions: updated.reactions || {},
                    comments: Array.isArray(updated.comments)
                      ? updated.comments
                      : [],
                  }
                : item
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    supabase,
    currentUserEmail,
    selectedDate,
    getSenderProfile,
    getCachedOrCreateSignedUrl,
    fetchStreak,
  ]);

  const handleToggleLike = async (e: React.MouseEvent, item: VlogItem) => {
    e.stopPropagation();
    const existingReactions = item.reactions || {};
    const myKey = currentUserProfile.key;
    const isLiked = Boolean(existingReactions[myKey]);

    const nextReactions = { ...existingReactions };
    if (isLiked) {
      delete nextReactions[myKey];
    } else {
      nextReactions[myKey] = "❤️";
    }

    setVlogs((prev) =>
      prev.map((v) => (v.id === item.id ? { ...v, reactions: nextReactions } : v))
    );

    await supabase
      .from("vlogs")
      .update({ reactions: nextReactions })
      .eq("id", item.id);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetItem = vlogs.find((v) => v.id === activeCommentVlogId);
    const rawText = commentDraft.trim();
    if (!targetItem || !rawText || sendingComment) return;

    setSendingComment(true);
    const newComment: VlogComment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: currentUserProfile.name,
      text: rawText,
      created_at: new Date().toISOString(),
    };

    const nextComments = [...(targetItem.comments || []), newComment];
    setCommentDraft("");

    setVlogs((prev) =>
      prev.map((v) =>
        v.id === targetItem.id ? { ...v, comments: nextComments } : v
      )
    );

    try {
      await supabase
        .from("vlogs")
        .update({ comments: nextComments })
        .eq("id", targetItem.id);
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (item: VlogItem, commentId: string) => {
    const nextComments = (item.comments || []).filter((c) => c.id !== commentId);
    setVlogs((prev) =>
      prev.map((v) => (v.id === item.id ? { ...v, comments: nextComments } : v))
    );
    await supabase
      .from("vlogs")
      .update({ comments: nextComments })
      .eq("id", item.id);
  };

  const handleDelete = async (e: React.MouseEvent, item: VlogItem) => {
    e.stopPropagation();
    if (deletingId) return;
    setDeletingId(item.id);

    try {
      await supabase.storage.from("vlogs").remove([item.video_path]);
      await supabase.from("vlogs").delete().eq("id", item.id);
      signedUrlCache.delete(item.video_path);
      setVlogs((prev) => prev.filter((v) => v.id !== item.id));
      fetchStreak();
    } finally {
      setDeletingId(null);
    }
  };

  const formatExactTime = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
  };

  const handleDownload = async (e: React.MouseEvent, item: VlogItem) => {
    e.stopPropagation();
    if (!item.signedUrl || downloadingId) return;

    setDownloadingId(item.id);
    try {
      const res = await fetch(item.signedUrl);
      if (!res.ok) throw new Error("Failed to fetch video");

      const blob = await res.blob();
      const ext =
        blob.type.includes("mp4") || item.video_path.endsWith(".mp4")
          ? "mp4"
          : "webm";
      const senderSlug = getSenderProfile(item.user_email)
        .name.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      const safeTime = formatExactTime(item.recorded_at).replace(":", "-");
      const filename = `kg-log-${senderSlug}-${selectedDate}-${safeTime}.${ext}`;

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      window.open(item.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingId(null);
    }
  };

  const formatSlotHour = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:00`;
  };

  const currentHourSlot = useMemo(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:00`;
  }, []);

  const hasCurrentHourClipFromMe = useMemo(() => {
    if (selectedDate !== todayStr) return true;
    const nowHr = new Date().getHours();
    return vlogs.some(
      (v) =>
        new Date(v.recorded_at).getHours() === nowHr &&
        v.user_email.toLowerCase() === currentUserEmail.toLowerCase()
    );
  }, [vlogs, selectedDate, todayStr, currentUserEmail]);

  const formatDateHeader = (dateStr: string) => {
    if (dateStr === todayStr) return "Today";
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const openStoryAt = (index: number) => {
    if (vlogs.length === 0) return;
    setStoryIndex(Math.max(0, Math.min(index, vlogs.length - 1)));
    setStoryOpen(true);
  };

  const nextStory = () => {
    if (storyIndex < vlogs.length - 1) {
      setStoryIndex((prev) => prev + 1);
    } else {
      setStoryOpen(false);
    }
  };

  const prevStory = () => {
    if (storyIndex > 0) {
      setStoryIndex((prev) => prev - 1);
    }
  };

  const reversedVlogs = useMemo(() => [...vlogs].reverse(), [vlogs]);
  const activeCommentVlog = useMemo(
    () => vlogs.find((v) => v.id === activeCommentVlogId) || null,
    [vlogs, activeCommentVlogId]
  );

  return (
    <div className="w-full max-w-md mx-auto pb-28 space-y-5">
      {/* Live Partner Post Toast Banner */}
      {liveAlert && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#5B8DEF]/40 bg-[#5B8DEF]/15 px-4 py-2.5 text-xs text-sky-200 shadow-lg">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#5B8DEF] shrink-0 animate-bounce" />
            <span className="font-medium">{liveAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            className="text-sky-300/70 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Centered "Today ▾" Selector + Logo Streak Counter + Alert Bell */}
      <div className="relative flex items-center justify-center pt-1">
        <div className="flex items-center gap-2.5">
          <label className="relative inline-flex items-center gap-1.5 border-b border-white/40 pb-0.5 text-base font-semibold text-white cursor-pointer hover:border-[#5B8DEF] transition">
            <span>{formatDateHeader(selectedDate)}</span>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-300" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Select date"
              className="absolute inset-0 opacity-0 cursor-pointer scheme-dark"
            />
          </label>

          {/* Logo-Styled Mutual Streak Counter Pill */}
          <div
            title={`${streakDays}-day mutual streak (both Kartik & Gawan posted)`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${
              streakDays > 0
                ? "border-[#FFF2B2]/45 bg-[#FFF2B2]/12 text-[#FFF2B2] shadow-[0_0_12px_rgba(255,242,178,0.14)]"
                : "border-white/10 bg-[#1A1A1E] text-zinc-400"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Mutual Streak"
              className="h-4 w-4 rounded-full object-cover"
            />
            <span>
              {streakDays} {streakDays === 1 ? "day" : "days"}
            </span>
          </div>
        </div>

        {notifPermission !== "unsupported" && (
          <button
            type="button"
            onClick={requestNotifications}
            title={
              notifPermission === "granted"
                ? "Alerts active"
                : "Enable new clip alerts"
            }
            className={`absolute right-1 flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
              notifPermission === "granted"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-white/10 bg-[#1A1A1E] text-zinc-300 hover:bg-white/10"
            }`}
          >
            {notifPermission === "granted" ? (
              <BellRing className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Bell className="h-3.5 w-3.5 text-[#5B8DEF]" />
            )}
          </button>
        )}
      </div>

      {/* Current Empty Hour Slot ("11:00" Cloud Pill + Dotted "Tap to shoot" Box) */}
      {selectedDate === todayStr && !hasCurrentHourClipFromMe && onOpenCamera && (
        <div className="space-y-2.5">
          {/* Cream Cloud Hour Badge */}
          <div className="flex justify-center">
            <div className="relative inline-flex items-center justify-center rounded-full bg-[#FFF2B2] px-5 py-1 text-xs font-bold text-zinc-900 shadow-[0_2px_10px_rgba(255,242,178,0.25)]">
              <span className="tracking-wide">{currentHourSlot}</span>
            </div>
          </div>

          {/* Dotted Polka-Dot Empty Shoot Card */}
          <div
            onClick={onOpenCamera}
            style={{
              backgroundImage:
                "radial-gradient(rgba(255, 255, 255, 0.14) 1.5px, transparent 1.5px)",
              backgroundSize: "16px 16px",
            }}
            className="relative flex aspect-16/10 w-full flex-col items-center justify-center rounded-[26px] border border-white/10 bg-[#1C1C1E] p-4 shadow-xl cursor-pointer transition hover:border-[#5B8DEF]/60 active:scale-[0.99]"
          >
            {/* Top-left "Me" Pill */}
            <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                className="h-6 w-6 rounded-full object-cover border border-white/20"
              />
              <span className="text-xs font-semibold text-white">Me</span>
            </div>

            <span className="text-2xl font-bold tracking-tight text-zinc-400">
              {currentHourSlot}
            </span>
            <span className="mt-2 rounded-full bg-white/12 px-4 py-1.5 text-xs font-semibold text-zinc-200 backdrop-blur-xs">
              Tap to shoot
            </span>
          </div>
        </div>
      )}

      {/* Recorded Vlogs Feed (Logus / Us Style) */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-zinc-400 gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#5B8DEF]" />
          Loading moments...
        </div>
      ) : reversedVlogs.length === 0 ? (
        <div className="py-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-zinc-200">
            No vlog yet on this day
          </p>
          <p className="text-xs text-zinc-500">
            Tap the camera button below to record your first clip!
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {reversedVlogs.map((item) => {
            const profile = getSenderProfile(item.user_email);
            const isOwner =
              item.user_email.toLowerCase() === currentUserEmail.toLowerCase();
            const chronologicalIdx = vlogs.findIndex((v) => v.id === item.id);
            const reactions = item.reactions || {};
            const likedByMe = Boolean(reactions[currentUserProfile.key]);
            const likeCount = Object.keys(reactions).length;
            const comments = item.comments || [];

            return (
              <div key={item.id} className="space-y-2.5">
                {/* Cream Cloud Hour Pill Above Each Vlog */}
                <div className="flex justify-center">
                  <div className="inline-flex items-center justify-center rounded-full bg-[#FFF2B2] px-5 py-1 text-xs font-bold text-zinc-900 shadow-[0_2px_10px_rgba(255,242,178,0.2)]">
                    <span className="tracking-wide">
                      {formatSlotHour(item.recorded_at)}
                    </span>
                  </div>
                </div>

                {/* Rounded Vlog Card with Centered Timestamp & Bottom-Right Cute Badges */}
                <div
                  onClick={() => openStoryAt(chronologicalIdx)}
                  className="group relative aspect-16/10 w-full overflow-hidden rounded-[26px] border border-white/15 bg-[#141417] shadow-2xl cursor-pointer transition hover:border-[#5B8DEF]/60"
                >
                  {item.signedUrl ? (
                    <ViewportVlogVideo src={item.signedUrl} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                      Video unavailable
                    </div>
                  )}

                  {/* Light Vignette so Video Preview Stays Clear & Text Stays Readable */}
                  <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/35 via-transparent to-black/40" />

                  {/* Top-Left Sender Avatar + Name & Top-Right Download / Delete */}
                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold shadow ${profile.avatarBg}`}
                      >
                        {profile.initial}
                      </span>
                      <span className="text-sm font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
                        {profile.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.signedUrl && (
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={(e) => handleDownload(e, item)}
                          aria-label="Download clip"
                          title="Download clip"
                          className="rounded-full bg-black/45 p-1.5 text-zinc-200 hover:bg-[#5B8DEF]/80 hover:text-white transition cursor-pointer disabled:opacity-40 backdrop-blur-xs"
                        >
                          {downloadingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {isOwner && (
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={(e) => handleDelete(e, item)}
                          aria-label="Delete clip"
                          className="rounded-full bg-black/45 p-1.5 text-zinc-200 hover:bg-red-500/80 hover:text-white transition cursor-pointer disabled:opacity-40 backdrop-blur-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Center Exact Timestamp & Caption Overlay */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <span className="text-2xl font-bold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                      {formatExactTime(item.recorded_at)}
                    </span>
                    {item.caption && (
                      <p className="mt-1 line-clamp-2 text-xs font-medium text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        {item.caption}
                      </p>
                    )}
                  </div>

                  {/* Bottom-Right Cute Comment & Heart Pills */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-3 right-3.5 flex items-center gap-2"
                  >
                    {/* Cream Speech-Bubble Comment Pill */}
                    <button
                      type="button"
                      onClick={() => setActiveCommentVlogId(item.id)}
                      aria-label="Open comments"
                      className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-md border border-white/15 hover:bg-black/65 transition cursor-pointer"
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFF2B2] text-zinc-900">
                        <MessageCircle className="h-3 w-3 fill-zinc-900" />
                      </span>
                      <span>{comments.length}</span>
                    </button>

                    {/* Pink Heart Like Pill */}
                    <button
                      type="button"
                      onClick={(e) => handleToggleLike(e, item)}
                      aria-label={likedByMe ? "Unlike clip" : "Like clip"}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold backdrop-blur-md border transition cursor-pointer ${
                        likedByMe
                          ? "bg-pink-500/35 border-pink-300/60 text-white scale-105"
                          : "bg-black/45 border-white/15 text-white hover:bg-black/65"
                      }`}
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F9A8D4] text-zinc-900">
                        <Heart
                          className={`h-3 w-3 ${
                            likedByMe
                              ? "fill-rose-600 text-rose-600"
                              : "fill-zinc-900 text-zinc-900"
                          }`}
                        />
                      </span>
                      <span>{likeCount}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Bottom Glass Navigation Dock (Logus Style) */}
      <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2">
        <div className="flex items-center gap-5 rounded-full border border-white/15 bg-[#1C1C22]/85 px-5 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          {/* Play Day Recap Button */}
          <button
            type="button"
            disabled={vlogs.length === 0}
            onClick={() => openStoryAt(0)}
            title="Play Day Recap"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-amber-300 hover:bg-white/20 transition cursor-pointer disabled:opacity-35"
          >
            <Sparkles className="h-5 w-5" />
          </button>

          {/* Center K&G Log Brand Emblem */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            title="Scroll to top"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 p-1 ring-2 ring-[#5B8DEF]/60 transition hover:scale-105 cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="K&G Log"
              className="h-full w-full rounded-full object-cover"
            />
          </button>

          {/* Shoot Camera Button */}
          {onOpenCamera && (
            <button
              type="button"
              onClick={onOpenCamera}
              title="Shoot Hourly Clip"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#5B8DEF] text-white shadow-[0_0_15px_rgba(91,141,239,0.5)] hover:brightness-110 transition cursor-pointer"
            >
              <Camera className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Comment Drawer Sheet (Opens when tapping 💬 pill) */}
      {activeCommentVlog && (
        <div
          onClick={() => setActiveCommentVlogId(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#16161B] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">
                  Comments ({(activeCommentVlog.comments || []).length})
                </span>
                <span className="text-xs text-zinc-400">
                  • {formatExactTime(activeCommentVlog.recorded_at)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveCommentVlogId(null)}
                className="rounded-full bg-white/10 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
              {(activeCommentVlog.comments || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No comments yet. Leave a quick note!
                </p>
              ) : (
                (activeCommentVlog.comments || []).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-2 rounded-2xl bg-white/5 px-3 py-2 text-xs"
                  >
                    <p className="text-zinc-200 wrap-break-word">
                      <span className="font-bold text-white">{c.sender}: </span>
                      {c.text}
                    </p>
                    {c.sender === currentUserProfile.name && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteComment(activeCommentVlog, c.id)
                        }
                        className="text-zinc-500 hover:text-red-400 shrink-0 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddComment}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                maxLength={140}
                autoFocus
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Write a reply..."
                className="w-full rounded-full border border-white/15 bg-[#22222A] px-4 py-2 text-xs text-white placeholder-zinc-400 outline-none focus:border-[#5B8DEF]"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim() || sendingComment}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#5B8DEF] text-white hover:brightness-110 disabled:opacity-40 transition cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Full-Screen Daily Story Recap Modal */}
      {storyOpen && vlogs[storyIndex] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-4">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-[#5B8DEF]/40 bg-[#121116] shadow-2xl">
            <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
              {vlogs.map((v, idx) => (
                <div
                  key={v.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                >
                  <div
                    className={`h-full transition-all ${
                      idx <= storyIndex ? "w-full bg-white" : "w-0"
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between">
              {(() => {
                const activeClip = vlogs[storyIndex];
                const profile = getSenderProfile(activeClip.user_email);
                return (
                  <div className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 backdrop-blur-md">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${profile.avatarBg}`}
                    >
                      {profile.initial}
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {profile.name}
                    </span>
                    <span className="text-[11px] text-zinc-300">
                      • {formatExactTime(activeClip.recorded_at)}
                    </span>
                  </div>
                );
              })()}

              <div className="flex items-center gap-2">
                {vlogs[storyIndex].signedUrl && (
                  <button
                    type="button"
                    disabled={downloadingId === vlogs[storyIndex].id}
                    onClick={(e) => handleDownload(e, vlogs[storyIndex])}
                    aria-label="Download clip"
                    title="Download clip"
                    className="rounded-full bg-black/50 p-2 text-white backdrop-blur-md hover:bg-black/70 transition cursor-pointer disabled:opacity-40"
                  >
                    {downloadingId === vlogs[storyIndex].id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setStoryOpen(false)}
                  aria-label="Close story recap"
                  className="rounded-full bg-black/50 p-2 text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative aspect-3/4 w-full bg-black">
              <video
                key={vlogs[storyIndex].id}
                src={vlogs[storyIndex].signedUrl}
                autoPlay
                playsInline
                onEnded={nextStory}
                className="h-full w-full object-cover"
              />

              <button
                type="button"
                onClick={prevStory}
                aria-label="Previous clip"
                className="absolute inset-y-16 left-0 w-1/3 flex items-center justify-start pl-2 text-white/40 hover:text-white cursor-pointer"
              >
                {storyIndex > 0 && <ChevronLeft className="h-6 w-6" />}
              </button>
              <button
                type="button"
                onClick={nextStory}
                aria-label="Next clip"
                className="absolute inset-y-16 right-0 w-1/3 flex items-center justify-end pr-2 text-white/40 hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-6 w-6" />
              </button>

              {vlogs[storyIndex].caption && (
                <div className="absolute bottom-14 left-4 right-4 rounded-2xl bg-black/60 px-4 py-2 text-center text-xs text-white backdrop-blur-md">
                  {vlogs[storyIndex].caption}
                </div>
              )}

              {/* Bottom Like & Comment Pills inside Story Player */}
              <div className="absolute bottom-3 inset-x-4 z-20 flex items-center justify-center gap-3">
                {(() => {
                  const activeClip = vlogs[storyIndex];
                  const activeReactions = activeClip.reactions || {};
                  const likedByMe = Boolean(
                    activeReactions[currentUserProfile.key]
                  );
                  const likeCount = Object.keys(activeReactions).length;
                  const commentCount = (activeClip.comments || []).length;

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setStoryOpen(false);
                          setActiveCommentVlogId(activeClip.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-white/20 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-md hover:bg-black/75 cursor-pointer"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFF2B2] text-zinc-900">
                          <MessageCircle className="h-3 w-3 fill-zinc-900" />
                        </span>
                        <span>{commentCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(e, activeClip)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold backdrop-blur-md border transition cursor-pointer ${
                          likedByMe
                            ? "bg-pink-500/35 border-pink-300 text-white scale-105"
                            : "bg-black/55 border-white/20 text-white hover:bg-black/75"
                        }`}
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F9A8D4] text-zinc-900">
                          <Heart
                            className={`h-3 w-3 ${
                              likedByMe
                                ? "fill-rose-600 text-rose-600"
                                : "fill-zinc-900 text-zinc-900"
                            }`}
                          />
                        </span>
                        <span>{likeCount}</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
