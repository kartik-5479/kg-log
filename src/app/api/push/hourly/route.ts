import { NextResponse } from "next/server";
import { createRequire } from "module";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const webpush = require("web-push") as {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: unknown,
    payload: string
  ) => Promise<unknown>;
};

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:kartiknabha5479@gmail.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  const now = new Date();
  const istHour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(now)
  );

  if (istHour < 8 || istHour > 23) {
    return NextResponse.json({ skipped: true, reason: "Quiet hours", istHour });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const oneHourAgo = new Date(now.getTime() - 55 * 60 * 1000).toISOString();
  const { data: recentVlogs, error: vlogsError } = await supabase
    .from("vlogs")
    .select("user_email")
    .gte("recorded_at", oneHourAgo);

  const postedEmails = new Set(
    (recentVlogs || []).map((v) => v.user_email.toLowerCase())
  );

  const { data: subs, error: subsError } = await supabase
    .from("push_subscriptions")
    .select("id, user_email, endpoint, subscription");

  const period = istHour >= 12 ? "PM" : "AM";
  const hour12 = istHour % 12 === 0 ? 12 : istHour % 12;
  const payload = JSON.stringify({
    title: `K&G Log • ${hour12}:00 ${period}`,
    body: "Time for your hourly mini-vlog! Tap to capture a quick moment.",
    url: "/dashboard",
    tag: `kg-hourly-${now.toISOString().slice(0, 13)}`,
  });

  let sent = 0;
  let skippedRecent = 0;
  const errors: { email: string; statusCode?: number; message: string }[] = [];

  for (const row of subs || []) {
    if (postedEmails.has(row.user_email.toLowerCase())) {
      skippedRecent += 1;
      continue;
    }

    try {
      await webpush.sendNotification(row.subscription, payload);
      sent += 1;
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string; body?: string };
      errors.push({
        email: row.user_email,
        statusCode: e?.statusCode,
        message: e?.body || e?.message || String(err),
      });
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", row.id);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    sent,
    totalSubs: (subs || []).length,
    skippedRecent,
    istHour,
    subsError: subsError?.message ?? null,
    vlogsError: vlogsError?.message ?? null,
    errors,
  });
}
