import { Suspense } from "react";
import type { Metadata } from "next";
import { Compare } from "./compare";
export const metadata: Metadata = { title: "Compare courses" };
export default function Page() { return <Suspense><Compare /></Suspense>; }
