"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useMotionValue, useTransform } from "motion/react";
import { Mail, Eye, EyeOff, Loader2, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isAllowedUser } from "@/lib/auth/allowlist";

export default function LampLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [isOn, setIsOn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // If redirected back with an error (e.g. unauthorized Google account), turn lamp on & show message
  useEffect(() => {
    const err = searchParams.get("error");
    if (err === "unauthorized") {
      setIsOn(true);
      setErrorMsg("Access restricted: This private space is only for Kartik & Gawan.");
    } else if (err === "auth_failed") {
      setIsOn(true);
      setErrorMsg("Sign-in could not be completed. Please try again.");
    }
  }, [searchParams]);

  const pullY = useMotionValue(0);
  const stringHeight = useTransform(pullY, (latest) => 88 + Math.max(0, latest));

  const toggleLamp = () => {
    setErrorMsg(null);
    setIsOn((prev) => !prev);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAllowedUser(email)) {
      setErrorMsg("Access restricted: Only Kartik & Gawan can enter K&G Log.");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#0A0A0C] text-white flex flex-col justify-between select-none">
      {/* Top Header Bar */}
      <header className="relative z-20 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="K&G Log Logo"
            className="h-10 w-10 rounded-xl object-cover border border-white/15 shadow-md"
          />
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white leading-none">
              K&amp;G Log
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Our Daily Mini-Vlogs • Only for Us
            </p>
          </div>
        </div>
      </header>

      {/* Main Interactive Stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-10 px-6 py-6 lg:flex-row lg:justify-around lg:gap-16">
        {/* Left Side: Standing Floor Lamp + Pull Cord */}
        <div className="relative flex flex-col items-center justify-center pt-6 lg:pt-0">
          <motion.div
            animate={{ opacity: isOn ? 0.45 : 0.85 }}
            transition={{ duration: 0.4 }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <span className="text-[11px] font-medium tracking-[0.22em] text-zinc-400 uppercase">
              Pull the string to toggle login
            </span>
            <svg
              className="mt-1.5 h-5 w-5 translate-x-14 text-zinc-500"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path
                d="M7 4c6 1 10 6 10 13m0 0l-3.5-3.5M17 17l3.5-3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>

          {/* Lamp Assembly */}
          <div className="relative flex flex-col items-center">
            <motion.div
              initial={false}
              animate={{
                opacity: isOn ? 1 : 0,
                scale: isOn ? 1 : 0.85,
              }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="pointer-events-none absolute -top-12 h-105 w-105 rounded-full bg-amber-300/15 blur-3xl"
            />

            <motion.div
              initial={false}
              animate={{
                opacity: isOn ? 1 : 0,
                scaleY: isOn ? 1 : 0.92,
              }}
              style={{
                transformOrigin: "top center",
                clipPath: "polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)",
              }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="pointer-events-none absolute top-4 h-82.5 w-90 sm:h-92.5 sm:w-105 bg-linear-to-b from-amber-200/35 via-amber-300/12 to-transparent"
            />

            <button
              type="button"
              onClick={toggleLamp}
              aria-label="Toggle lamp light"
              className="group relative z-20 flex flex-col items-center focus:outline-none cursor-pointer"
            >
              <div className="h-3.5 w-36 sm:w-44 rounded-full bg-linear-to-b from-zinc-700 to-zinc-900 shadow-lg border border-white/10 transition-transform group-hover:scale-[1.02]" />
              <motion.div
                animate={{
                  backgroundColor: isOn ? "#FEF08A" : "#27272A",
                  boxShadow: isOn
                    ? "0 8px 32px rgba(253, 224, 71, 0.85)"
                    : "none",
                }}
                transition={{ duration: 0.25 }}
                className="-mt-1 h-3 w-24 sm:w-28 rounded-b-full"
              />
            </button>

            {/* Draggable Pull-String Cord */}
            <div className="relative z-30 w-36 sm:w-44">
              <div className="absolute right-6 top-0 flex flex-col items-center">
                <motion.div
                  style={{ height: stringHeight }}
                  className="w-0.5 bg-linear-to-b from-zinc-500 to-amber-200/80"
                />
                <motion.button
                  type="button"
                  aria-label="Pull string to toggle login"
                  drag="y"
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.45 }}
                  dragTransition={{ bounceStiffness: 450, bounceDamping: 22 }}
                  style={{ y: pullY }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 20) {
                      toggleLamp();
                    }
                  }}
                  onClick={toggleLamp}
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.95 }}
                  className="h-5 w-3 -mt-0.5 rounded-full bg-linear-to-b from-amber-300 to-amber-500 shadow-[0_0_12px_rgba(251,191,36,0.6)] cursor-grab active:cursor-grabbing border border-amber-100/50"
                />
              </div>
            </div>

            <div className="relative z-10 h-64 sm:h-72 w-1.5 bg-linear-to-b from-zinc-800 via-zinc-900 to-zinc-950" />

            <div className="relative z-10 flex flex-col items-center">
              <div className="h-3 w-28 sm:w-32 rounded-full bg-linear-to-b from-zinc-800 to-zinc-950 border border-white/5 shadow-2xl" />
              <motion.div
                animate={{ opacity: isOn ? 0.65 : 0 }}
                transition={{ duration: 0.4 }}
                className="pointer-events-none -mt-2 h-6 w-64 rounded-full bg-amber-300/20 blur-xl"
              />
            </div>
          </div>
        </div>

        {/* Right Side: Animated Login Card */}
        <div className="w-full max-w-100 min-h-105 flex items-center justify-center">
          <AnimatePresence mode="wait">
            {isOn ? (
              <motion.div
                key="login-card"
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 18, scale: 0.96 }}
                transition={{
                  type: "spring",
                  stiffness: 260,
                  damping: 22,
                }}
                className="w-full rounded-3xl border border-white/10 bg-[#141318]/90 p-7 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              >
                <div className="text-center mb-6">
                  <h2 className="text-2xl font-semibold tracking-tight text-white">
                    Welcome Back
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    Log in to K&amp;G Log
                  </p>
                </div>

                {errorMsg && (
                  <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSignIn} className="space-y-4">
                  <div className="relative">
                    <input
                      type="email"
                      required
                      disabled={loading}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full rounded-xl border border-white/10 bg-[#1C1B22] px-4 py-3.5 pr-11 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-violet-500/70 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                    />
                    <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  </div>

                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      disabled={loading}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full rounded-xl border border-white/10 bg-[#1C1B22] px-4 py-3.5 pr-11 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-violet-500/70 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] py-3.5 text-sm font-semibold tracking-wider text-white uppercase shadow-[0_8px_25px_rgba(124,58,237,0.4)] hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing In...
                      </>
                    ) : (
                      "Sign In"
                    )}
                  </motion.button>
                </form>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-xs text-zinc-500">or</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#1C1B22] py-3.5 text-sm font-medium text-zinc-200 hover:bg-[#24232C] transition cursor-pointer disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Continue with Google
                </motion.button>
              </motion.div>
            ) : (
              <motion.div
                key="dark-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="hidden lg:flex flex-col items-center text-center text-zinc-600"
              >
                <p className="text-sm">Room is dark.</p>
                <p className="text-xs mt-1">
                  Pull the lamp cord to illuminate the login form.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <footer className="relative z-20 py-4 text-center text-xs text-zinc-500">
        Private 2-Person Journal • Keep in Touch, Every Hour
      </footer>
    </div>
  );
}