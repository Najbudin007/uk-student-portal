import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COURSES, courseBySlugs, universityBySlug } from "@/lib/mock/data";
import { CourseDetail } from "./course-detail";

export function generateStaticParams() { return COURSES.map((c) => ({ uniSlug: c.university_slug, courseSlug: c.slug })); }

type P = { params: Promise<{ uniSlug: string; courseSlug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { uniSlug, courseSlug } = await params;
  const c = courseBySlugs(uniSlug, courseSlug);
  const u = universityBySlug(uniSlug);
  return { title: c && u ? `${c.award} ${c.title} — ${u.name}` : "Course" };
}

export default async function Page({ params }: P) {
  const { uniSlug, courseSlug } = await params;
  const c = courseBySlugs(uniSlug, courseSlug);
  const u = universityBySlug(uniSlug);
  if (!c || !u || c.status !== "published" || u.status !== "published") notFound();
  const jsonLd = { "@context": "https://schema.org", "@type": "Course", name: `${c.award} ${c.title}`, description: c.summary, provider: { "@type": "CollegeOrUniversity", name: u.name, sameAs: u.website_url } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <CourseDetail courseId={c.id} />
    </>
  );
}
