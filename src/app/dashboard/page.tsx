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
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0A0A0C]/85 backdrop-blur-md px-5 py-3.5">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="K&G Log"
            className="h-9 w-9 rounded-xl object-cover border border-white/15"
          />
          <div>
            <h1 className="text-sm font-semibold leading-none">K&amp;G Log</h1>
            <p className="mt-1 text-[11px] text-zinc-400">{user.email}</p>
          </div>
        </div>
        <SignOutButton />
      </header>

      <main className="flex-1 px-4 py-6">
        <DashboardClient userEmail={user.email} />
      </main>
    </div>
  );
}