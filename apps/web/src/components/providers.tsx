"use client";
import { ThemeProvider } from "next-themes";
import { ToastProvider, TooltipProvider } from "@repo/ui";
import { StoreProvider } from "@/lib/store";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <StoreProvider>
        <TooltipProvider>
          <ToastProvider>{children}</ToastProvider>
        </TooltipProvider>
      </StoreProvider>
    </ThemeProvider>
  );
}
