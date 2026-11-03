import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header, BottomTabs, Footer } from "@/components/shell";
import { CompareTray } from "@/components/domain";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "InterviewReady — Study in the UK", template: "%s · InterviewReady" },
  description: "Find UK universities and courses, check entry requirements, prepare for IELTS, PTE and interviews, and connect with approved consultancies.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0b1220" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-dvh bg-bg font-sans text-text">
        <Providers>
          <Header />
          <main id="main" className="pb-20 lg:pb-0">{children}</main>
          <Footer />
          <CompareTray />
          <BottomTabs />
        </Providers>
      </body>
    </html>
  );
}
