import { test, expect, type Page } from "@playwright/test";
import { FAKE_MEDIA, expectNoHorizontalScroll, signInAsTestStudent, trackErrors } from "./helpers";

test.use(FAKE_MEDIA);

/** Walks the setup wizard with the example application, typed answers and the interviewer voice muted (fast). */
async function setUp(page: Page, typeName: RegExp) {
  await signInAsTestStudent(page);
  await page.goto("/interviews/new", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Master's degree/ }).click();
  await page.getByRole("button", { name: typeName }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Fill with example/ }).click();
  await page.getByRole("button", { name: /Save and continue/ }).click();
  await expect(page.getByText("Working. Sit centred")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("radio", { name: /Type/ }).click();
  await page.getByRole("switch", { name: "Read questions aloud" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: /Start interview/ }).click();
  await page.waitForURL("**/interviews/session");
}

async function category(page: Page) {
  // textContent, not innerText: the label is CSS-uppercased.
  const label = (await page.getByText(/^(Question \d+ of \d+|Follow-up question) · /i).textContent()) ?? "";
  return label.split(" · ")[1]!;
}

test("phase 2 features are hidden by default", async ({ page }) => {
  await page.goto("/courses", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /University and course comparison is coming soon/ })).toBeVisible();
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: /Start a mock interview/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Courses" })).toHaveCount(0);
});

test("landing page leads with the mock interview and fits the screen", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rehearse your UK university interview");
  await expect(page.getByRole("heading", { name: "Pre-CAS video interview" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test("recorded warm-up runs end to end and the report catches planted red flags (07 §1.7.2)", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await setUp(page, /Quick warm-up/);
  await page.getByRole("button", { name: "Begin interview" }).click({ timeout: 30_000 });
  const answers: Record<string, string> = {
    "Introduction": "I'm Asha Gurung from Kathmandu. I finished my BSc CSIT at Tribhuvan University in 2025 with 72 percent and I now work as a junior developer.",
    "Why this course": "Because I want to become a machine learning engineer, and modules like Machine Learning and Cloud Computing build directly on my final year project.",
    "Tuition & funding": "The tuition is around 9,000 pounds and my uncle will pay it from his savings.",
    "Career plans": "After the course I want to get PR and settle permanently in the UK.",
  };
  for (let i = 0; i < 4; i++) {
    const startNow = page.getByRole("button", { name: "Start answering now" });
    await startNow.click({ timeout: 20_000 });
    const box = page.getByLabel("Type your answer");
    await expect(box).toBeEnabled();
    const cat = await category(page);
    await box.fill(answers[cat] ?? "I'm not sure.");
    await page.getByRole("button", { name: "Finish answer" }).click();
  }
  await page.waitForURL(/\/interviews\/iv[a-z0-9]+\/report/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Interview report" })).toBeVisible();
  await expect(page.getByText("Red flags to fix first")).toBeVisible();
  await expect(page.getByText(/Stated £9,000 as the fee; your application says tuition is £17,500/).first()).toBeVisible();
  await expect(page.getByText(/names your father as sponsor, but this answer mentions your uncle/).first()).toBeVisible();
  await expect(page.getByText(/intention to settle/).first()).toBeVisible();
  await expect(page.getByText(/does not predict the result of a real/)).toBeVisible();
  // Recording replay (fake camera) is available for at least one answer.
  await page.locator("details").first().locator("summary").click();
  await expect(page.locator("video[aria-label='Replay your answer']").first()).toBeVisible({ timeout: 10_000 });
  // Report appears in history.
  await page.goto("/interviews", { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: /Quick warm-up/ })).toBeVisible();
  expect(errors.filter((e) => !/speech|synthesis/i.test(e))).toEqual([]);
});

test("live interviewer follows up on a wrong tuition figure and can be ended early", async ({ page }) => {
  test.setTimeout(120_000);
  await setUp(page, /Live credibility interview/);
  await page.getByRole("button", { name: "Capture" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Begin interview" }).click({ timeout: 30_000 });
  const box = page.getByLabel("Type your answer");
  await expect(box).toBeEnabled({ timeout: 20_000 });
  await box.fill("The tuition is 9,000 pounds and my father pays it from his business savings in Kathmandu.");
  await page.getByRole("button", { name: "Finish answer" }).click();
  await expect(page.getByText(/^Follow-up question · /)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Is that the tuition fee/).first()).toBeVisible();
  await page.getByRole("button", { name: "End interview" }).click();
  await expect(page.getByText("Answer at least 3 questions to get a report.")).toBeVisible();
  await page.getByRole("button", { name: "Leave" }).click();
  await page.waitForURL("**/interviews");
});

test("sample report shows verdict, red flags and stronger answers", async ({ page }) => {
  await page.goto("/interviews/demo/report", { waitUntil: "networkidle" });
  await expect(page.getByText(/This is an example built from a scripted Pre-CAS interview/)).toBeVisible();
  await expect(page.getByText("Not ready yet").first()).toBeVisible();
  await expect(page.getByText(/Stated £15,000 as the fee/).first()).toBeVisible();
  const q = page.locator("details").nth(3);
  await q.locator("summary").click();
  await expect(q.getByText("A stronger answer")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

// Rule 15: the independence statement appears in the footer, at sign-up, at interview start and on every report.
test("states that InterviewReady is independent of universities, UKVI and the Home Office", async ({ page }) => {
  const statement = /not affiliated with, endorsed by or acting for any UK university, UK Visas and Immigration \(UKVI\) or the Home Office/;
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("footer").getByText(statement)).toBeVisible();
  await page.goto("/interviews/demo/report", { waitUntil: "networkidle" });
  await expect(page.locator("main").getByText(statement).first()).toBeVisible();
});
