import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { UNIVERSITIES, universityBySlug } from "@/lib/mock/data";
import { UniversityDetail } from "./university-detail";

export function generateStaticParams() { return UNIVERSITIES.map((u) => ({ uniSlug: u.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ uniSlug: string }> }): Promise<Metadata> {
  const u = universityBySlug((await params).uniSlug);
  return { title: u?.name ?? "University" };
}

export default async function Page({ params }: { params: Promise<{ uniSlug: string }> }) {
  const u = universityBySlug((await params).uniSlug);
  if (!u || u.status !== "published") notFound();
  const jsonLd = { "@context": "https://schema.org", "@type": "CollegeOrUniversity", name: u.name, url: u.website_url, address: { "@type": "PostalAddress", addressLocality: u.city, addressCountry: "GB" } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Suspense><UniversityDetail slug={u.slug} /></Suspense>
    </>
  );
}
