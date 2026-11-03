import { Suspense } from "react";
import type { Metadata } from "next";
import { VerifyCode } from "./verify-code";
export const metadata: Metadata = { title: "Enter your code" };
export default function Page() { return <Suspense><VerifyCode /></Suspense>; }
