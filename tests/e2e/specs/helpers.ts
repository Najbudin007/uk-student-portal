import { expect, test, type Page } from "@playwright/test";

/** Collects uncaught page errors and console errors (ignoring favicon noise). */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(`console: ${m.text()}`); });
  return errors;
}

/**
 * Real sign-in through core-api (phone + OTP). Needs core-api running with OTP_DRIVER=test and the test numbers
 * +977 9800000001–9800000004; each parallel worker uses its own number so their codes don't cancel each other.
 * Creates the account on first use (consents ticked), otherwise signs straight in.
 */
export function testPhone() {
  return `980000000${(test.info().parallelIndex % 4) + 1}`;
}

export async function signInAsTestStudent(page: Page, opts: { checkWrongCode?: boolean } = {}) {
  await page.goto("/auth/sign-in", { waitUntil: "networkidle" });
  await page.getByPlaceholder(/98X/).fill(testPhone());
  await page.getByRole("button", { name: "Send code" }).click();
  await page.waitForURL("**/verify-code**");
  if (opts.checkWrongCode) {
    await page.getByLabel("Digit 1").fill("123456");
    await expect(page.getByText(/That code didn't match\. \d tries? left/)).toBeVisible();
  }
  await page.getByLabel("Digit 1").fill("000000");
  await page.waitForURL(/\/(dashboard|auth\/finish)/);
  if (page.url().includes("/auth/finish")) {
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter your first name")).toBeVisible();
    await page.getByLabel("First name").fill("Asha");
    await page.getByLabel("Last name").fill("Gurung");
    await page.getByRole("checkbox").nth(0).click();
    await page.getByRole("checkbox").nth(1).click();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");
  }
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page must not scroll horizontally (10-ui-ux §11.5)").toBeLessThanOrEqual(1);
}

/** Chromium's fake camera/microphone so the interview room can record without a real device. */
export const FAKE_MEDIA = {
  permissions: ["camera", "microphone"],
  launchOptions: {
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
  },
};
