import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { signInAsTestStudent, trackErrors } from "./helpers";

/**
 * The consultancy loop across all three apps (docs/spec/11 §8, docs/spec/15 §6), against real servers:
 * staff create and approve a consultancy and invite its owner (apps/admin) → the owner accepts, sets up MFA and gets
 * the invite code (apps/partner) → a student joins with consent (apps/web) → the owner sees the student, adds a note
 * and uploads a logo → the student sees "In partnership with …" → the student leaves and disappears from the portal.
 *
 * Needs ADMIN_URL, PARTNER_URL and a staff super admin: E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, E2E_STAFF_TOTP (base32).
 */
const ADMIN = process.env.ADMIN_URL;
const PARTNER = process.env.PARTNER_URL;
const STAFF = { email: process.env.E2E_STAFF_EMAIL, password: process.env.E2E_STAFF_PASSWORD, totp: process.env.E2E_STAFF_TOTP };

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s). `offset` steps ahead so two sign-ins never reuse a time step. */
function totp(secret: string, offset = 0) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** A tiny valid PNG (64×64, one colour), built here so the test needs no fixture file. */
function png(): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const t = Buffer.from(type); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(64, 0); ihdr.writeUInt32BE(64, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: 64 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(64 * 3, 0x3c)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function staffSignIn(page: Page) {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("Email").fill(STAFF.email!);
  await page.getByLabel("Password").fill(STAFF.password!);
  await page.getByRole("button", { name: "Continue" }).click();
  // A code can't be used twice (replay protection), and wrong codes count towards the account lock-out. So wait for
  // the start of a fresh 30-second window; its code can't have been used by an earlier run.
  await page.waitForTimeout(30_000 - (Date.now() % 30_000) + 500);
  await page.getByLabel("Authenticator code").fill(totp(STAFF.totp!));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL("**/reviews");
}

test.describe("consultancy portal", () => {
  test.skip(!ADMIN || !PARTNER || !STAFF.email || !STAFF.password || !STAFF.totp, "needs ADMIN_URL, PARTNER_URL and E2E_STAFF_* (see header)");
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "runs once, on desktop");
  test.setTimeout(180_000);

  test("staff onboard a consultancy; its owner sees only consenting students; branding reaches the student", async ({ browser, page }) => {
    const name = `E2E Pathways ${Date.now().toString(36)}`;
    const ownerEmail = `owner-${Date.now().toString(36)}@e2e.test`;
    const password = "correct horse 42 battery";

    // 1. Staff: create, approve and invite the owner (apps/admin).
    const admin = await browser.newPage();
    admin.on("dialog", (d) => void d.accept(d.type() === "prompt" ? "Documents checked in E2E" : undefined));
    await staffSignIn(admin);
    const adminErrors = trackErrors(admin);   // after sign-in: a reused code is rejected on purpose
    await admin.goto(`${ADMIN}/tenants`);
    await admin.getByRole("button", { name: "Add consultancy" }).click();
    await admin.getByLabel("name", { exact: true }).fill(name);
    await admin.getByRole("button", { name: "Create" }).click();
    await admin.getByRole("link", { name }).click();
    await admin.getByRole("button", { name: "Approve" }).click();
    await expect(admin.getByText("approved", { exact: true })).toBeVisible();
    await admin.getByLabel("Invite by email").fill(ownerEmail);
    await admin.getByRole("button", { name: "Send invite" }).click();
    const inviteUrl = (await admin.locator("code").filter({ hasText: "/accept-invite/" }).innerText()).trim();
    expect(inviteUrl).toMatch(/\/accept-invite\/[A-Za-z0-9]{48}$/);

    // 2. Owner: accept, sign in, set up MFA (apps/partner).
    const owner = await browser.newPage();
    const ownerErrors = trackErrors(owner);
    owner.on("dialog", (d) => void d.accept());
    await owner.goto(inviteUrl.replace(/^https?:\/\/[^/]+/, PARTNER!));
    await expect(owner.getByRole("heading", { name: `Join ${name}` })).toBeVisible();
    await owner.getByLabel("First name").fill("Maya");
    await owner.getByLabel("Last name").fill("Shrestha");
    await owner.getByLabel("Choose a password").fill(password);
    await owner.getByLabel("Confirm password").fill(password);
    await owner.getByRole("checkbox").click();
    await owner.getByRole("button", { name: "Accept invite" }).click();
    await owner.waitForURL("**/login?email=*");
    await owner.getByLabel("Password").fill(password);
    await owner.getByRole("button", { name: "Continue" }).click();
    await expect(owner.getByRole("img", { name: "Authenticator set-up code" })).toBeVisible();   // QR drawn locally
    await owner.getByText("Can't scan? Enter this key").click();
    const secret = (await owner.locator("details code").innerText()).trim();
    await owner.getByLabel("6-digit code").fill(totp(secret));
    await owner.getByRole("button", { name: "Verify" }).click();
    await expect(owner.getByRole("heading", { name: "Hello, Maya" })).toBeVisible();
    await expect(owner.getByText("No students yet")).toBeVisible();
    await owner.getByRole("link", { name: "Invite students" }).first().click();
    const code = (await owner.locator(".font-mono").first().innerText()).trim();
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
    await expect(owner.getByRole("img", { name: /QR code for/ })).toBeVisible();

    // 3. Student: join with consent (apps/web).
    await signInAsTestStudent(page);
    await page.goto(`/join/${code}`);
    await expect(page.getByText(`Share your interview results with ${name}?`)).toBeVisible();
    await page.getByLabel("I agree to share").click();
    await page.getByRole("button", { name: `Join ${name}` }).click();
    await expect(page.getByText(`You're linked to`)).toBeVisible();

    // 4. Owner: the student is listed (no contact details), a note can be added; branding upload.
    await owner.goto(`${PARTNER}/students`);
    const row = owner.getByRole("link", { name: /Asha/ }).first();
    await expect(row).toBeVisible();
    await expect(owner.getByText(/@|\+977/)).toHaveCount(0);
    await row.click();
    await expect(owner.getByText("Only interviews since joining")).toBeVisible();
    await owner.getByLabel("New note").fill("Practise the tuition-fee answer before Friday.");
    await owner.getByRole("button", { name: "Add note" }).click();
    await expect(owner.getByText("Practise the tuition-fee answer before Friday.")).toBeVisible();
    await owner.goto(`${PARTNER}/settings`);
    await owner.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png() });
    await expect(owner.getByRole("img", { name: "Current logo" })).toBeVisible();

    // 5. Student: "In partnership with …" with the logo; then leaves.
    await page.goto("/dashboard");
    await expect(page.getByText("In partnership with")).toBeVisible();
    const logo = page.locator('img[src*="/api/v1/consultancies/"]').first();
    await expect(logo).toBeVisible();
    await expect.poll(() => logo.evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : -1))).toBe(64);
    await page.goto("/account");
    page.on("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Leave consultancy" }).click();
    await expect(page.getByText("Consultancy code")).toBeVisible();

    // 6. Owner: the student is gone at once (11 §12 #6).
    await owner.goto(`${PARTNER}/students`);
    await expect(owner.getByText("No students match")).toBeVisible();

    // Staff see the owner on the team, with MFA set up.
    await admin.reload();
    await expect(admin.getByText(ownerEmail)).toBeVisible();
    expect([...adminErrors, ...ownerErrors]).toEqual([]);
  });

  test("staff pages behind the admin proxy load: consultancies, revenue, university patterns, students", async ({ browser }) => {
    const admin = await browser.newPage();
    await staffSignIn(admin);
    const errors = trackErrors(admin);
    for (const [path, heading] of [["/tenants", /Consultancies/], ["/revenue", /Revenue/], ["/patterns", /Interview patterns/], ["/students", /Students/]] as const) {
      await admin.goto(`${ADMIN}${path}`);
      await expect(admin.getByRole("heading", { level: 1 }).filter({ hasText: heading })).toBeVisible();
    }
    await admin.goto(`${ADMIN}/patterns`);
    await admin.locator('a[href^="/patterns/0"]').first().click();   // a pattern version (ULID)
    await expect(admin.getByText("Question categories")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
