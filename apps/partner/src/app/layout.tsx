import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@repo/ui";
import { Shell } from "@/components/shell";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Headings (docs/spec/10 §2): a grotesque with character for display sizes; Inter stays the reading face.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display-face", display: "swap", weight: ["500", "600", "700"] });
export const metadata: Metadata = { title: { default: "InterviewReady for consultancies", template: "%s · InterviewReady partner" }, robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${display.variable}`}>
      <body className="min-h-dvh bg-bg font-sans text-text"><ToastProvider><Shell>{children}</Shell></ToastProvider></body>
    </html>
  );
}
