import { test, expect } from "@playwright/test";
import { expectNoHorizontalScroll, signInAsTestStudent, trackErrors } from "./helpers";

/** Every student page renders without errors or horizontal scroll, signed out and signed in. */
const ROUTES = ["/", "/interviews/guide", "/how-we-evaluate", "/auth/sign-in", "/dashboard", "/interviews", "/interviews/new", "/credits", "/me", "/account"];

for (const signedIn of [false, true]) {
  test.describe(signedIn ? "signed in" : "guest", () => {
    test.beforeEach(async ({ page }) => { if (signedIn) await signInAsTestStudent(page); });
    for (const route of ROUTES) {
      test(`renders ${route}`, async ({ page }) => {
        const errors = trackErrors(page);
        await page.goto(route, { waitUntil: "networkidle" });
        await page.waitForTimeout(500);
        expect(errors).toEqual([]);
        await expectNoHorizontalScroll(page);
      });
    }
  });
}

test("removed prototype pages are gone", async ({ request }) => {
  for (const p of ["/courses", "/universities", "/consultancies", "/prep/ielts", "/interviews/demo/report"]) {
    expect((await request.get(p)).status(), p).toBe(404);
  }
});
