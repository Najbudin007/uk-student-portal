import { Suspense } from "react";
import type { Metadata } from "next";
import { Finish } from "./finish";
export const metadata: Metadata = { title: "Finish setting up" };
export default function Page() { return <Suspense><Finish /></Suspense>; }
