import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header, BottomTabs, Footer } from "@/components/shell";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Headings (docs/spec/10 §2): a grotesque with character for display sizes; Inter stays the reading face.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display-face", display: "swap", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "InterviewReady — AI mock interviews for UK universities", template: "%s · InterviewReady" },
  description: "Practise your UK Pre-CAS, university credibility and UKVI interviews with a realistic AI interviewer, then get a detailed report on what to fix.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0a1028" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh bg-bg font-sans text-text">
        <Providers>
          <Header />
          <main id="main" className="pb-20 lg:pb-0">{children}</main>
          <Footer />
          <BottomTabs />
        </Providers>
      </body>
    </html>
  );
}
