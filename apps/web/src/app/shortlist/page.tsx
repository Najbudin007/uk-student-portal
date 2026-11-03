import type { Metadata } from "next";
import { ShortlistPage } from "./shortlist";
export const metadata: Metadata = { title: "Shortlist" };
export default function Page() { return <ShortlistPage />; }
