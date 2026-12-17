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
    process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  // Check current hour in IST (Asia/Kolkata)
  const now = new Date();
  const istHour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(now)
  );

  // Only remind between 8 AM and 11 PM IST
  if (istHour < 8 || istHour > 23) {
    return NextResponse.json({ skipped: true, reason: "Quiet hours" });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Find who already posted in the last 55 minutes
  const oneHourAgo = new Date(now.getTime() - 55 * 60 * 1000).toISOString();
  const { data: recentVlogs } = await supabase
    .from("vlogs")
    .select("user_email")
    .gte("recorded_at", oneHourAgo);

  const postedEmails = new Set(
    (recentVlogs || []).map((v) => v.user_email.toLowerCase())
  );

  const { data: subs } = await supabase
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
  for (const row of subs || []) {
    if (postedEmails.has(row.user_email.toLowerCase())) continue;

    try {
      await webpush.sendNotification(row.subscription, payload);
      sent += 1;
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      // Clean up expired/unsubscribed device tokens
      if (statusCode === 404 || statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", row.id);
      }
    }
  }

  return NextResponse.json({ ok: true, sent, istHour });
}
