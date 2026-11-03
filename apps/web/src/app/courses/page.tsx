import { Suspense } from "react";
import type { Metadata } from "next";
import { CourseSearchPage } from "./search-page";

export const metadata: Metadata = { title: "Search UK courses" };

export default function Page() {
  return <Suspense><CourseSearchPage /></Suspense>;
}
