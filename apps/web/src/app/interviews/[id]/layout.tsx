import { notFound } from "next/navigation";

/** Interview ids are ULIDs; anything else (e.g. the removed /interviews/demo/report prototype) is a 404. */
export default async function InterviewLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test((await params).id)) notFound();
  return children;
}
