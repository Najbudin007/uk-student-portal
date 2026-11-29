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

/** Phase 2 features are off by default; their specs switch them on (the code is kept behind flags). */
export async function enablePhase2(page: Page) {
  await page.addInitScript(() => {
    try {
      const k = "ir-proto-v2";
      const s = JSON.parse(localStorage.getItem(k) || "{}");
      s.flags = { ...(s.flags || {}), "phase3.interview": true, "phase2.directory": true, "phase2.matching": true, "phase2.consultancies": true, "phase3.ielts": true, "phase4.pte": true, "phase4.booking": true };
      localStorage.setItem(k, JSON.stringify(s));
    } catch { /* ignore */ }
  });
}

/** Chromium's fake camera/microphone so the interview room can record without a real device. */
export const FAKE_MEDIA = {
  permissions: ["camera", "microphone"],
  launchOptions: {
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
  },
};
