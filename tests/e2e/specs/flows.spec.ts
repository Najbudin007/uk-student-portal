import { test, expect } from "@playwright/test";
import { CANONICAL_SEARCH, enablePhase2, signInAsTestStudent } from "./helpers";

// Phase 2 features (directory, matching, IELTS…) are behind flags that are off by default.
test.beforeEach(async ({ page }) => { await enablePhase2(page); });

test("canonical search returns exactly the manchester_msc_cs fixture (04 §5.2)", async ({ page }) => {
  await page.goto(CANONICAL_SEARCH, { waitUntil: "networkidle" });
  await expect(page.getByText(/^3 courses$/)).toBeVisible();
  const unis = await page.locator(".group p.truncate").allInnerTexts();
  expect(unis.slice(0, 3)).toEqual(["University of Northbridge", "Irwell Valley University", "Pennine Metropolitan University"]);
});

test("guest shortlist is merged into the account on phone sign-in (ACC-11)", async ({ page }) => {
  await page.goto("/courses?city=manchester&subject=data-science", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Save .* to shortlist$/ }).first().click();
  await expect(page.getByText(/Saved on this device/)).toBeVisible();
  await signInAsTestStudent(page, { checkWrongCode: true });
  await page.goto("/shortlist", { waitUntil: "networkidle" });
  await expect(page.getByText(/My shortlist \(1\)/)).toBeVisible();
});

test("compare holds at most 4 courses (04 §8)", async ({ page }) => {
  await page.goto("/courses?subject=computing", { waitUntil: "networkidle" });
  const boxes = page.getByRole("checkbox", { name: "Compare" });
  for (let i = 0; i < 5; i++) { await boxes.nth(i).click(); await page.waitForTimeout(150); }
  await expect(page.getByText("Compare holds up to 4 courses")).toBeVisible();
  await page.getByRole("link", { name: /Compare \(4\/4\)/ }).click();
  await page.waitForURL("**/compare?c=**");
  await expect(page.locator("thead a")).toHaveCount(4);
});

test("empty results suggest the filter whose removal helps most (04 §5.7.13)", async ({ page }) => {
  await page.goto("/courses?city=belfast&subject=mba&tuition_max=12000", { waitUntil: "networkidle" });
  await expect(page.getByText(/No courses match all 3 filters/)).toBeVisible();
  await page.getByRole("button", { name: /^Remove “/ }).click();
  await expect(page.getByText(/No courses match/)).toBeHidden();
});

// Needs the student's English test scores, which come from the API in Phase 2 (eligibility is a Phase 2 feature, behind a flag).
test.fixme("eligibility names the writing gap (04 §6.3.4)", async ({ page }) => {
  await signInAsTestStudent(page);
  await page.goto("/universities/irwell-valley-university/courses/msc-computer-science", { waitUntil: "networkidle" });
  await expect(page.getByText("Writing: you need 6.0, you have 5.5")).toBeVisible();
  await expect(page.getByText(/It is not an admission decision/)).toBeVisible();
});

test("AI-invented entities are dropped and sponsored stays separate (rules 2 & 3)", async ({ page }) => {
  await signInAsTestStudent(page);
  await page.goto("/consultancies", { waitUntil: "networkidle" });
  await expect(page.getByText(/AI suggested “Fake Global Education Ltd”/)).toBeVisible({ timeout: 10_000 });
  const sponsored = page.locator('section[aria-labelledby="sponsored-h"]');
  await expect(sponsored).toContainText("Sponsored");
  await expect(sponsored).not.toContainText("Global Dream Consultants"); // suspended, despite an active placement
});

test("writing feedback is labelled as an estimate (rule 6)", async ({ page }) => {
  await page.goto("/prep/ielts/writing", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /insert a sample band-6 essay/ }).click();
  await page.getByRole("button", { name: "Submit for feedback" }).click();
  await expect(page.getByText("Estimated overall")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Estimated band, not an official IELTS score/)).toBeVisible();
});
