import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Fredoka } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});

export const metadata: Metadata = {
  title: "K&G Log",
  description: "Private 2-Person Hourly Mini-Vlog Journal",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "K&G Log",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${fredoka.variable}`}
      suppressHydrationWarning
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-black text-white selection:bg-[#5B8DEF]/30 min-h-dvh"
      >
        {/* Logus Fluorescent Sky-Blue Viewport Frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 rounded-[28px] sm:rounded-[34px] border-4 border-[#5B8DEF] shadow-[inset_0_0_16px_rgba(91,141,239,0.55),0_0_20px_rgba(91,141,239,0.45)]"
        />

        {/* App Content */}
        <div className="relative min-h-dvh p-1">{children}</div>
      </body>
    </html>
  );
}
