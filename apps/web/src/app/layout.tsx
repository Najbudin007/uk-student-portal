import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header, BottomTabs, Footer } from "@/components/shell";
import { CompareTray } from "@/components/domain";
import { PhaseRouteGate } from "@/components/phase-gate";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "InterviewReady — AI mock interviews for UK universities", template: "%s · InterviewReady" },
  description: "Practise your UK Pre-CAS, university credibility and UKVI interviews with a realistic AI interviewer, then get a detailed report on what to fix.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0b1220" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-dvh bg-bg font-sans text-text">
        <Providers>
          <Header />
          <main id="main" className="pb-20 lg:pb-0"><PhaseRouteGate>{children}</PhaseRouteGate></main>
          <Footer />
          <CompareTray />
          <BottomTabs />
        </Providers>
      </body>
    </html>
  );
}
