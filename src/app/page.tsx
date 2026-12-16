import { Suspense } from "react";
import LampLogin from "@/components/LampLogin";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#0A0A0C]" />}>
      <LampLogin />
    </Suspense>
  );
}