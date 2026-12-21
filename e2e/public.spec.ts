import { expect, test } from "@playwright/test";

test("home page and main sections load", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("header")).toBeVisible();
  for (const path of ["/past-papers", "/subjects", "/about", "/privacy"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
  }
  await expect(page.getByRole("heading", { name: "Privacy notice" })).toBeVisible();
});

test("footer links to the privacy notice", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Privacy notice" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("learner registration asks for privacy consent", async ({ page }) => {
  await page.goto("/register/student");
  await expect(page.getByText("privacy notice", { exact: false }).first()).toBeVisible();
});

test("scheduled jobs refuse callers without the secret", async ({ request }) => {
  expect((await request.get("/api/cron/daily")).status()).toBe(401);
  expect((await request.get("/api/cron/backup")).status()).toBe(401);
});

test("private pages send visitors to sign in", async ({ page }) => {
  await page.goto("/list/income");
  await expect(page).toHaveURL(/sign-in/);
});
