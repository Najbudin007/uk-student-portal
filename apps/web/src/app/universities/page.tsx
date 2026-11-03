import { Suspense } from "react";
import type { Metadata } from "next";
import { UniversityList } from "./university-list";

export const metadata: Metadata = { title: "UK universities" };
export default function Page() { return <Suspense><UniversityList /></Suspense>; }
