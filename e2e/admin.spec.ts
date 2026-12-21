import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.describe("admin", () => {
  test.beforeEach(async ({ page }) => signIn(page, "admin1"));

  test("money pages load", async ({ page }) => {
    await page.goto("/list/income");
    await expect(page.getByText("Income, last 12 months")).toBeVisible();
    await page.goto("/list/subscriptions");
    await expect(page.getByRole("heading", { name: "Promo codes" })).toBeVisible();
  });

  test("can add a promo code", async ({ page }, info) => {
    const code = `E2E${info.project.name.toUpperCase().slice(0, 3)}${Date.now() % 10000}`;
    await page.goto("/list/subscriptions");
    await page.fill("input[name=code]", code);
    await page.fill("input[name=percentOff]", "15");
    await page.getByRole("button", { name: "Add code" }).click();
    await expect(page.getByText(code)).toBeVisible();
  });

  test("past papers, practice and privacy requests load", async ({ page }) => {
    for (const [path, heading] of [["/list/past-papers", "Past papers"], ["/list/practice", "Past-paper practice"], ["/list/privacy-requests", "Privacy requests"]]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    }
  });
});
