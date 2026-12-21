import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("parent can ask for their information to be deleted", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one request is enough");
  await signIn(page, "parent1");
  await page.goto("/settings");
  await page.getByRole("button", { name: "Ask to delete my information" }).click();
  await page.fill("textarea[name=reason]", "Testing");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("is with the school")).toBeVisible();
});
