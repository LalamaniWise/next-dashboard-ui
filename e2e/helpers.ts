import { expect, type Page } from "@playwright/test";

export const signIn = async (page: Page, username: string) => {
  await page.goto("/sign-in");
  await page.fill("#username", username);
  await page.fill("#password", "password123");
  await page.click("button.btn-primary");
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 15_000 });
};
