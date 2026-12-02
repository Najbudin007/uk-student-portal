"use client";
import { useParams } from "next/navigation";
import { PageTitle, SignInGate } from "@/components/domain";
import { ConsultancySection } from "@/components/account/consultancy";

/** A consultancy's invite link: /join/{code}. Sign in (or sign up), then confirm what you share. */
export default function Join() {
  const { code } = useParams<{ code: string }>();
  return (
    <SignInGate reason="join your consultancy">
      <div className="container-page flex max-w-xl flex-col gap-4 pb-10">
        <PageTitle title="Join your consultancy" sub="Your consultancy can follow your practice and help you prepare." />
        <ConsultancySection initialCode={decodeURIComponent(code).toUpperCase()} />
      </div>
    </SignInGate>
  );
}
