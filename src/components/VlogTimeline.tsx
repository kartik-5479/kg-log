"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Film,
  Loader2,
  Play,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Calendar,
  Sparkles,
  Bell,
  BellRing,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const REACTION_EMOJIS = ["❤️", "😂", "🔥", "🥺", "✨"] as const;

interface VlogItem {
  id: string;
  user_email: string;
  video_path: string;
  duration_sec: number;
  caption: string | null;
  recorded_at: string;
  reactions?: Record<string, string>;
  signedUrl?: string;
}

interface VlogTimelineProps {
  refreshTrigger: number;
  currentUserEmail: string;
}

export default function VlogTimeline({
  refreshTrigger,
  currentUserEmail,
}: VlogTimelineProps) {
  const supabase = useMemo(() => createClient(), []);
  const [vlogs, setVlogs] = useState<VlogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
  });

  // Story Recap & Deletion State
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyIndex, setStoryIndex] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openPickerId, setOpenPickerId] = useState<string | null>(null);

  // Realtime Banner & Browser Notification State
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
    } else {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const requestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      new Notification("K&G Log Alerts Active", {
        body: "You're already set up to receive alerts when a new clip is posted!",
        icon: "/logo.png",
      });
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === "granted") {
      new Notification("K&G Log Alerts Enabled", {
        body: "You'll get notified when a new mini-vlog is posted!",
        icon: "/logo.png",
      });
    }
  };

  const getSenderProfile = useCallback((email: string) => {
    const lower = email.toLowerCase();
    if (lower.includes("kartik")) {
      return {
        key: "kartik",
        name: "Kartik",
        initial: "K",
        badgeClass: "bg-violet-500/30 border-violet-400/50 text-violet-200",
        dotClass: "bg-violet-400",
      };
    }
    if (lower.includes("gawan") || lower.startsWith("g")) {
      return {
        key: "gawan",
        name: "Gawan",
        initial: "G",
        badgeClass: "bg-amber-500/30 border-amber-400/50 text-amber-200",
        dotClass: "bg-amber-400",
      };
    }
    const prefix = email.split("@")[0];
    const formatted = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    return {
      key: prefix.toLowerCase(),
      name: formatted,
      initial: formatted.charAt(0),
      badgeClass: "bg-sky-500/30 border-sky-400/50 text-sky-200",
      dotClass: "bg-sky-400",
    };
  }, []);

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
        const { data: signed } = await supabase.storage
          .from("vlogs")
          .createSignedUrl(item.video_path, 3600);
        return {
          ...item,
          reactions: item.reactions || {},
          signedUrl: signed?.signedUrl,
        };
      })
    );

    setVlogs(withUrls);
    setLoading(false);
  }, [supabase, selectedDate]);

  useEffect(() => {
    fetchVlogsForDate();
  }, [fetchVlogsForDate, refreshTrigger]);

  // Subscribe to Realtime INSERT & UPDATE events on vlogs
  useEffect(() => {
    const channel = supabase
      .channel("kg-vlogs-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "vlogs" },
        async (payload) => {
          const newClip = payload.new as VlogItem;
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

          const clipDate = new Date(newClip.recorded_at);
          const clipDateStr = `${clipDate.getFullYear()}-${String(
            clipDate.getMonth() + 1
          ).padStart(2, "0")}-${String(clipDate.getDate()).padStart(2, "0")}`;

          if (clipDateStr === selectedDate) {
            const { data: signed } = await supabase.storage
              .from("vlogs")
              .createSignedUrl(newClip.video_path, 3600);

            setVlogs((prev) => {
              if (prev.some((v) => v.id === newClip.id)) return prev;
              return [
                ...prev,
                {
                  ...newClip,
                  reactions: newClip.reactions || {},
                  signedUrl: signed?.signedUrl,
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
                ? { ...item, reactions: updated.reactions || {} }
                : item
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, currentUserEmail, selectedDate, getSenderProfile]);

  const handleToggleReaction = async (item: VlogItem, emoji: string) => {
    const existingReactions = item.reactions || {};
    const myKey = currentUserProfile.key;
    const currentEmoji = existingReactions[myKey];

    const nextReactions = { ...existingReactions };
    if (currentEmoji === emoji) {
      delete nextReactions[myKey];
    } else {
      nextReactions[myKey] = emoji;
    }

    setOpenPickerId(null);
    setVlogs((prev) =>
      prev.map((v) => (v.id === item.id ? { ...v, reactions: nextReactions } : v))
    );

    await supabase
      .from("vlogs")
      .update({ reactions: nextReactions })
      .eq("id", item.id);
  };

  const handleDelete = async (
    e: React.MouseEvent,
    item: VlogItem
  ) => {
    e.stopPropagation();
    if (deletingId) return;
    setDeletingId(item.id);

    try {
      await supabase.storage.from("vlogs").remove([item.video_path]);
      await supabase.from("vlogs").delete().eq("id", item.id);
      setVlogs((prev) => prev.filter((v) => v.id !== item.id));
    } finally {
      setDeletingId(null);
    }
  };

  const hourlyMap = useMemo(() => {
    const map = new Map<number, VlogItem[]>();
    for (const clip of vlogs) {
      const hr = new Date(clip.recorded_at).getHours();
      const existing = map.get(hr) || [];
      existing.push(clip);
      map.set(hr, existing);
    }
    return map;
  }, [vlogs]);

  const formatHourLabel = (hr: number) => {
    if (hr === 0) return "12 am";
    if (hr < 12) return `${hr} am`;
    if (hr === 12) return "12 pm";
    return `${hr - 12} pm`;
  };

  const formatTime = (iso: string) => {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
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

  return (
    <div className="w-full max-w-md mx-auto space-y-6">
      {/* Live Partner Post Toast Banner */}
      {liveAlert && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-200 shadow-lg">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-300 shrink-0 animate-bounce" />
            <span className="font-medium">{liveAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            className="text-amber-300/70 hover:text-amber-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Date Picker, Alert Bell & 24-Hour Grid */}
      <div className="rounded-3xl border border-white/10 bg-[#141318] p-4 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1C1B22] px-3 py-2 text-xs text-zinc-200 cursor-pointer">
            <Calendar className="h-3.5 w-3.5 text-violet-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-medium text-white outline-none scheme-dark cursor-pointer"
            />
          </label>

          <div className="flex items-center gap-2">
            {notifPermission !== "unsupported" && (
              <button
                type="button"
                onClick={requestNotifications}
                title={
                  notifPermission === "granted"
                    ? "Browser alerts are active"
                    : notifPermission === "denied"
                    ? "Notifications blocked in browser settings"
                    : "Enable browser alerts"
                }
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition cursor-pointer ${
                  notifPermission === "granted"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : notifPermission === "denied"
                    ? "border-red-500/30 bg-red-500/10 text-red-300"
                    : "border-white/10 bg-[#1C1B22] text-zinc-300 hover:bg-white/10"
                }`}
              >
                {notifPermission === "granted" ? (
                  <BellRing className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Bell className="h-3.5 w-3.5 text-violet-400" />
                )}
                <span>
                  {notifPermission === "granted"
                    ? "Alerts On"
                    : notifPermission === "denied"
                    ? "Blocked"
                    : "Alerts"}
                </span>
              </button>
            )}

            {vlogs.length > 0 && (
              <button
                type="button"
                onClick={() => openStoryAt(0)}
                className="flex items-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-400/30 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/25 transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Play Day Recap ({vlogs.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* 24-Hour Logus Slot Grid */}
        <div>
          <div className="flex items-center justify-between mb-2 px-0.5">
            <span className="text-[11px] font-medium text-zinc-400">
              24-Hour Log Grid
            </span>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-violet-400" /> Kartik
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Gawan
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 24 }, (_, hr) => {
              const clips = hourlyMap.get(hr) || [];
              const hasClips = clips.length > 0;
              const firstClipIndex = hasClips
                ? vlogs.findIndex((v) => v.id === clips[0].id)
                : -1;

              return (
                <button
                  key={hr}
                  type="button"
                  disabled={!hasClips}
                  onClick={() => hasClips && openStoryAt(firstClipIndex)}
                  title={
                    hasClips
                      ? `${formatHourLabel(hr)} • ${clips.length} clip(s)`
                      : `${formatHourLabel(hr)} • Empty`
                  }
                  className={`flex flex-col items-center justify-center rounded-xl py-1.5 border text-[10px] transition ${
                    hasClips
                      ? "border-violet-400/40 bg-violet-500/15 text-white hover:bg-violet-500/25 cursor-pointer"
                      : "border-white/5 bg-[#1A1920] text-zinc-600 cursor-default"
                  }`}
                >
                  <span className="font-medium">{formatHourLabel(hr)}</span>
                  <div className="mt-1 flex items-center gap-0.5 h-1.5">
                    {clips.slice(0, 3).map((c) => {
                      const profile = getSenderProfile(c.user_email);
                      return (
                        <span
                          key={c.id}
                          className={`h-1.5 w-1.5 rounded-full ${profile.dotClass}`}
                        />
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Rectangular Boxes Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-10 text-zinc-400 gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading moments...
        </div>
      ) : reversedVlogs.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-[#141318] p-8 text-center">
          <Film className="h-8 w-8 text-violet-400 mx-auto mb-3 opacity-80" />
          <h3 className="text-sm font-semibold text-white">
            No clips logged on this date
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Record a 3s–8s check-in above to fill your hourly grid!
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Logged Moments ({reversedVlogs.length})
            </h2>
            <span className="text-[11px] text-zinc-500">Tap box to watch</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {reversedVlogs.map((item) => {
              const profile = getSenderProfile(item.user_email);
              const isOwner =
                item.user_email.toLowerCase() === currentUserEmail.toLowerCase();
              const chronologicalIdx = vlogs.findIndex((v) => v.id === item.id);
              const reactions = item.reactions || {};
              const myReaction = reactions[currentUserProfile.key];
              const isPickerOpen = openPickerId === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => openStoryAt(chronologicalIdx)}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#141318] shadow-lg cursor-pointer transition hover:border-violet-400/40"
                >
                  {/* Compact Rectangular Video Preview */}
                  <div className="relative aspect-4/3 w-full bg-black">
                    {item.signedUrl ? (
                      <video
                        src={item.signedUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover opacity-90 group-hover:opacity-100 transition"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[11px] text-zinc-500">
                        Unavailable
                      </div>
                    )}

                    {/* Top Gradient & Timestamp Overlay */}
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-linear-to-b from-black/80 via-black/40 to-transparent p-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold backdrop-blur-sm ${profile.badgeClass}`}
                        >
                          {profile.initial}
                        </span>
                        <span className="text-[11px] font-semibold text-white drop-shadow">
                          {formatTime(item.recorded_at)}
                        </span>
                      </div>

                      {isOwner && (
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={(e) => handleDelete(e, item)}
                          aria-label="Delete clip"
                          className="rounded-full bg-black/50 p-1 text-zinc-300 hover:bg-red-500/80 hover:text-white transition cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Center Play Pill */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 border border-white/25 text-white backdrop-blur-xs group-hover:scale-110 transition">
                        <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                      </div>
                    </div>

                    {/* Duration Tag Bottom-Right */}
                    <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                      {item.duration_sec}s
                    </span>
                  </div>

                  {/* Compact Footer: Caption + Reaction Pill */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between gap-1.5 px-2.5 py-2 bg-[#141318] border-t border-white/5"
                  >
                    <p className="truncate text-[11px] text-zinc-300 flex-1">
                      {item.caption || profile.name}
                    </p>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Existing Reactions */}
                      {Object.entries(reactions).map(([personKey, emoji]) => (
                        <span
                          key={personKey}
                          className="inline-flex items-center gap-0.5 rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300"
                        >
                          <span className="uppercase text-[8px] text-zinc-400 font-bold">
                            {personKey.charAt(0)}
                          </span>
                          <span>{emoji}</span>
                        </span>
                      ))}

                      {/* Quick Reaction Toggle Button */}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPickerId(isPickerOpen ? null : item.id)
                        }
                        aria-label="React to clip"
                        className={`rounded-full px-1.5 py-0.5 text-xs transition cursor-pointer ${
                          myReaction
                            ? "bg-violet-500/25 border border-violet-400/40"
                            : "bg-white/5 hover:bg-white/15 text-zinc-400"
                        }`}
                      >
                        {myReaction ? "+" : "☺"}
                      </button>
                    </div>
                  </div>

                  {/* Floating Emoji Picker Bar when tapped */}
                  {isPickerOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-x-1.5 bottom-10 z-20 flex items-center justify-around rounded-full border border-white/15 bg-[#1C1B22]/95 px-2 py-1.5 shadow-xl backdrop-blur-md"
                    >
                      {REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(item, emoji)}
                          className={`text-sm hover:scale-125 transition cursor-pointer ${
                            myReaction === emoji ? "scale-110" : ""
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen Daily Story Recap Modal (also displays reactions!) */}
      {storyOpen && vlogs[storyIndex] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-4">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-[#121116] shadow-2xl">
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
                      className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${profile.badgeClass}`}
                    >
                      {profile.initial}
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {profile.name}
                    </span>
                    <span className="text-[11px] text-zinc-300">
                      • {formatTime(activeClip.recorded_at)}
                    </span>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setStoryOpen(false)}
                aria-label="Close story recap"
                className="rounded-full bg-black/50 p-2 text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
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

              {/* Bottom Emoji Reaction Bar inside Full-Screen Player */}
              <div className="absolute bottom-3 inset-x-4 z-20 flex items-center justify-center gap-2">
                {REACTION_EMOJIS.map((emoji) => {
                  const activeReactions = vlogs[storyIndex].reactions || {};
                  const isSelected =
                    activeReactions[currentUserProfile.key] === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() =>
                        handleToggleReaction(vlogs[storyIndex], emoji)
                      }
                      className={`rounded-full px-3 py-1 text-base backdrop-blur-md transition cursor-pointer ${
                        isSelected
                          ? "bg-violet-500/40 border border-violet-300 scale-110"
                          : "bg-black/50 border border-white/15 hover:bg-black/75"
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}