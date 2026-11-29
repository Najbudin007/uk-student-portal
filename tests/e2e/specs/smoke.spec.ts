import { test, expect } from "@playwright/test";
import { CANONICAL_SEARCH, enablePhase2, expectNoHorizontalScroll, signInAsTestStudent, trackErrors } from "./helpers";

const ROUTES = [
  "/", "/courses", CANONICAL_SEARCH, "/courses?city=belfast&subject=mba&tuition_max=12000", "/courses?view=university&subject=computing",
  "/universities", "/universities/university-of-northbridge", "/universities/university-of-northbridge?tab=courses",
  "/universities/irwell-valley-university/courses/msc-computer-science", "/compare", "/shortlist", "/dashboard", "/saved-searches",
  "/account", "/me", "/prepare", "/how-we-verify", "/auth/sign-in", "/auth/verify-code", "/auth/finish", "/profile", "/matches",
  "/consultancies", "/consultancies/himalayan-pathways-education", "/prep/ielts", "/prep/ielts/writing", "/prep/ielts/reading",
  "/prep/ielts/speaking", "/prep/ielts/results/writing-demo", "/prep/pte", "/interviews", "/interviews/new", "/interviews/demo/report", "/interviews/guide",
  "/counsellors", "/counsellors/01JCOUN0000000000000000000", "/counsellors/01JCOUN0000000000000000000/book?service=s45&at=2026-11-06T10:00:00.000Z", "/bookings",
];
const SLOW = /matches|report|results|consultancies/;

for (const signedIn of [false, true]) {
  test.describe(signedIn ? "signed in" : "guest", () => {
    test.beforeEach(async ({ page }) => { await enablePhase2(page); if (signedIn) await signInAsTestStudent(page); });
    for (const route of ROUTES) {
      test(`renders ${route}`, async ({ page }) => {
        const errors = trackErrors(page);
        await page.goto(route, { waitUntil: "networkidle" });
        await page.waitForTimeout(SLOW.test(route) ? 3500 : 500);
        expect(errors).toEqual([]);
        await expectNoHorizontalScroll(page);
      });
    }
  });
}

test("unknown university and suspended consultancy return 404", async ({ request }) => {
  expect((await request.get("/universities/does-not-exist")).status()).toBe(404);
  expect((await request.get("/consultancies/global-dream-consultants")).status()).toBe(404);
});
