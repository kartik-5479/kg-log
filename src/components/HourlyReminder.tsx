"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { BellRing, Camera, X } from "lucide-react";

interface HourlyReminderProps {
  /** Whether the user already uploaded a clip during the current hour */
  hasClipThisHour: boolean;
  /** Callback to open the camera recorder immediately */
  onOpenCamera?: () => void;
  /** Optional start hour (0-23). Default: 8 (8 AM) */
  startHour?: number;
  /** Optional end hour (0-23). Default: 23 (11 PM) */
  endHour?: number;
}

function formatHourLabel(hour24: number): string {
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:00 ${period}`;
}

export default function HourlyReminder({
  hasClipThisHour,
  onOpenCamera,
  startHour = 8,
  endHour = 23,
}: HourlyReminderProps) {
  const [bannerHour, setBannerHour] = useState<string | null>(null);
  const lastNotifiedHourRef = useRef<string | null>(null);
  const hasClipRef = useRef(hasClipThisHour);

  useEffect(() => {
    hasClipRef.current = hasClipThisHour;
    if (hasClipThisHour) {
      setBannerHour(null);
    }
  }, [hasClipThisHour]);

  const fireReminder = useCallback(
    (now: Date) => {
      const hour = now.getHours();
      if (hour < startHour || hour > endHour) return;
      if (hasClipRef.current) return;

      const dateHourKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${hour}`;
      if (lastNotifiedHourRef.current === dateHourKey) return;
      lastNotifiedHourRef.current = dateHourKey;

      const label = formatHourLabel(hour);
      setBannerHour(label);

      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`K&G Log • ${label}`, {
            body: "Time for your hourly mini-vlog! Tap to capture a quick 3s–8s moment.",
            icon: "/logo.png",
            tag: `kg-hourly-${dateHourKey}`,
          });
        } catch {
          // Ignore browsers that restrict Notification constructor outside Service Worker
        }
      }
    },
    [startHour, endHour]
  );

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const scheduleNextHourTick = () => {
      const now = new Date();
      const msUntilNextHour =
        (60 - now.getMinutes()) * 60 * 1000 -
        now.getSeconds() * 1000 -
        now.getMilliseconds();

      timeoutId = setTimeout(() => {
        fireReminder(new Date());
        // After hitting the exact top of the hour, fire every 60 minutes
        intervalId = setInterval(() => {
          fireReminder(new Date());
        }, 60 * 60 * 1000);
      }, msUntilNextHour + 200);
    };

    scheduleNextHourTick();

    // Check whenever user returns to the tab/app in case a background timer was throttled
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fireReminder(new Date());
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fireReminder]);

  if (!bannerHour) return null;

  return (
    <div className="fixed top-4 left-1/2 z-50 w-[92%] max-w-md -translate-x-1/2">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFF2B2]/45 bg-[#16161B]/95 px-4 py-3 text-xs text-white shadow-[0_12px_30px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF2B2]/15 text-[#FFF2B2]">
            <BellRing className="h-4 w-4 animate-bounce" />
          </div>
          <div>
            <p className="font-bold text-[#FFF2B2]">
              {bannerHour} Vlog Reminder
            </p>
            <p className="text-[11px] text-zinc-300">
              Capture a quick check-in for this hour!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenCamera && (
            <button
              type="button"
              onClick={() => {
                setBannerHour(null);
                onOpenCamera();
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#5B8DEF] px-3 py-1.5 text-[11px] font-semibold text-white hover:brightness-110 transition cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              Shoot
            </button>
          )}
          <button
            type="button"
            onClick={() => setBannerHour(null)}
            aria-label="Dismiss reminder"
            className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
