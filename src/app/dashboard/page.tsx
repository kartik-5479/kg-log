import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import DashboardClient from "@/components/DashboardClient";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect("/");
  }

  return (
    <div className="min-h-dvh bg-[#0A0A0C] text-white flex flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2.5 border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-md px-3.5 sm:px-5 pt-3 pb-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="K&G Log"
            className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-cover border border-white/15"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold leading-tight">
              K&amp;G Log
            </h1>
            <p className="mt-0.5 truncate text-[11px] leading-tight text-zinc-400">
              {user.email}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <SignOutButton />
        </div>
      </header>

      <main className="flex-1 px-3.5 sm:px-4 py-5 sm:py-6">
        <DashboardClient userEmail={user.email} />
      </main>
    </div>
  );
}