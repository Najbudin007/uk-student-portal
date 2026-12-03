import { test, expect } from "@playwright/test";
import { FAKE_MEDIA, expectNoHorizontalScroll, signInAsTestStudent, trackErrors } from "./helpers";

test.use(FAKE_MEDIA);

test("landing page leads with the mock interview and fits the screen", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rehearse your UK university interview");
  await expect(page.getByRole("main").getByRole("link", { name: /Start a mock interview/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  expect(errors).toEqual([]);
});

// Rule 15: the independence statement appears in the footer, at sign-up, at interview start and on every report.
test("states that InterviewReady is independent of universities, UKVI and the Home Office", async ({ page }) => {
  const statement = /not affiliated with, endorsed by or acting for any UK university, UK Visas and Immigration \(UKVI\) or the Home Office/;
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("footer").getByText(statement)).toBeVisible();
  await page.goto("/how-we-evaluate", { waitUntil: "networkidle" });
  await expect(page.locator("main").getByText(statement).first()).toBeVisible();
});

test("the evaluation explainer shows the live rubric and the guardrails", async ({ page }) => {
  await page.goto("/how-we-evaluate", { waitUntil: "networkidle" });
  await expect(page.getByText(/uk_credibility v\d+/)).toBeVisible();
  await expect(page.getByText("Judge your accent, appearance", { exact: false })).toBeVisible();
});

test("interviews need sign-in", async ({ page }) => {
  await page.goto("/interviews/new", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /Sign in to start a mock interview/ })).toBeVisible();
});

/**
 * Full room flow with Chromium's fake camera: needs published templates with approved questions and a credit for the
 * test student in the e2e database (E2E_CONTENT_READY=1). The report itself needs the AI service, so this test stops
 * once the interview is submitted and the report page shows the pipeline progress.
 */
test("records, uploads and submits a demo interview, then shows the report pipeline", async ({ page }) => {
  test.skip(!process.env.E2E_CONTENT_READY, "needs approved content and a credit in the e2e database");
  test.setTimeout(240_000);
  await signInAsTestStudent(page);
  await page.goto("/interviews/new", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Free demo — UKVI/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Save and continue/ }).click();
  await expect(page.getByText(/Working\. Sit centred|No camera found/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("switch", { name: "Read questions aloud" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: "I agree to the recording terms" }).click();
  await page.getByRole("button", { name: /Start interview/ }).click();
  await page.waitForURL("**/room");
  if (await page.getByRole("button", { name: "Capture" }).isVisible()) await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Begin interview" }).click();
  for (let i = 0; i < 6; i++) {
    const finish = page.getByRole("button", { name: "Finish answer" });
    if (!(await finish.isVisible({ timeout: 30_000 }).catch(() => false))) break;
    await page.waitForTimeout(3000);
    await finish.click();
  }
  await page.waitForURL("**/report", { timeout: 120_000 });
  await expect(page.getByText(/Preparing your report|Interview-ready|Getting there|Needs work/)).toBeVisible();
});
