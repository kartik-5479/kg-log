"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton() {
  const router = useRouter();
  const supabase = createClient();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1C1B22] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10 transition cursor-pointer"
    >
      <LogOut className="h-3.5 w-3.5" />
      Sign Out
    </button>
  );
}