import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.describe("learner", () => {
  test.beforeEach(async ({ page }) => signIn(page, "student1"));

  test("home shows the streak and leaderboard", async ({ page }) => {
    await page.goto("/student");
    await expect(page.getByText("this week", { exact: false }).first()).toBeVisible();
  });

  test("practice and Ask NOVA open", async ({ page }) => {
    await page.goto("/list/practice");
    await expect(page.getByRole("heading", { name: "Past-paper practice" })).toBeVisible();
    await page.goto("/list/tutor");
    await expect(page.getByRole("heading", { name: "Ask NOVA" })).toBeVisible();
  });

  test("subscribe page shows the plans and invite link", async ({ page }) => {
    await page.goto("/list/subscribe");
    await expect(page.getByText("3 subjects").first()).toBeVisible();
    await expect(page.getByText("Invite friends", { exact: false })).toBeVisible();
  });

  test("can download their information", async ({ page }) => {
    await page.goto("/settings");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my information" }).click()]);
    const body = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8")));
    expect(body.learner.name).toBe("Lerato");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  test("admin pages are off limits", async ({ page }) => {
    await page.goto("/list/income");
    await expect(page).not.toHaveURL(/\/list\/income/);
  });
});
