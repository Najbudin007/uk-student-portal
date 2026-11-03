"use client";
import * as React from "react";
import { FlagGate } from "@/components/domain";
import { WritingResultView } from "@/components/writing-result";
import { Evaluating } from "@/components/test-player";
import { evaluateWriting, SAMPLE_ESSAY, WRITING_TASK_2, type WritingResult } from "@/lib/mock-ai/ielts";
import { useMockAI } from "@/lib/mock-ai/client";

export default function Page() {
  const { data } = useMockAI<WritingResult>(() => evaluateWriting(SAMPLE_ESSAY), []);
  return (
    <FlagGate flag="phase3.ielts" title="IELTS practice">
      {!data ? <Evaluating label="Loading result" steps={["Fetching evaluation"]} /> : (
        <div className="container-page py-6">
          <p className="text-sm text-muted">Example result · 2 Nov 2026</p>
          <h1 className="mb-4 text-2xl font-semibold">Writing Task 2 · Feedback</h1>
          <WritingResultView r={data} essay={SAMPLE_ESSAY} prompt={WRITING_TASK_2.prompt} target={6.0} />
        </div>
      )}
    </FlagGate>
  );
}
