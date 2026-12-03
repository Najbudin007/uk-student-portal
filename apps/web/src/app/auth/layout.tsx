import { AuthFrame, Mark } from "@repo/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-page flex min-h-[calc(100dvh-4rem)] py-8 sm:py-12">
      <AuthFrame inset statement="Rehearse your UK university interview before it counts"
        detail={<>Your report quotes your own words back to you, like <Mark>“It's around £15,000”</Mark>, so you know exactly what to fix.</>}>
        {children}
      </AuthFrame>
    </div>
  );
}
