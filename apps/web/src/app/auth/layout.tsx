export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="container-page flex min-h-[calc(100dvh-4rem)] justify-center py-8 sm:py-16"><div className="w-full max-w-md">{children}</div></div>;
}
