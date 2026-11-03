import { expect, type Page } from "@playwright/test";

/** Collects uncaught page errors and console errors (ignoring favicon noise). */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(`console: ${m.text()}`); });
  return errors;
}

export async function signInAsDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Open prototype controls/ }).click();
  await page.getByRole("button", { name: /Sign in as Asha/ }).click();
  await page.waitForURL("**/dashboard");
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page must not scroll horizontally (10-ui-ux §11.5)").toBeLessThanOrEqual(1);
}

export const CANONICAL_SEARCH =
  "/courses?q=computer+science&city=manchester&degree_level=postgraduate_taught&award=MSc&tuition_max=18000&intake_month=9&has_accommodation=true&ielts_overall=6.5&ielts=listening:6.0,reading:6.0,writing:6.0,speaking:6.0&sort=tuition_asc";
