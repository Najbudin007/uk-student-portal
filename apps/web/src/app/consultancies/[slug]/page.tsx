import { notFound } from "next/navigation";
import { consultancyBySlug } from "@/lib/mock-ai/consultancies";
import { ConsultancyDetail } from "./detail";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const c = consultancyBySlug((await params).slug);
  if (!c) notFound(); // 404 unless approved and active (06 §4)
  return <ConsultancyDetail slug={c.slug} />;
}
