import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Welcome123!";

function uniqueWeekday(): string {
  const date = new Date(Date.UTC(2031, 0, 1) + Math.floor(Math.random() * 700) * 86400000);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

async function signIn(page: Page, email: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
}

test("a correct sign-in opens the Availability page [R1.1]", async ({ page }) => {
  await signIn(page, "ava@roombook.test");
  await expect(page).toHaveURL(/\/availability/);
  await expect(page.getByRole("heading", { name: "Room availability" })).toBeVisible();
});

test("a booking is saved and listed in My Bookings [R4.1]", async ({ page }) => {
  await signIn(page, "ava@roombook.test");
  await expect(page).toHaveURL(/\/availability/);

  const date = uniqueWeekday();
  await page.locator("#day").fill(date);
  await page.getByRole("button", { name: "New booking" }).click();

  await page.locator("#room").click();
  await page.getByRole("option").first().click();
  await page.locator("#booking-date").fill(date);
  await page.locator("#start-time").fill("09:00");
  await page.locator("#end-time").fill("09:30");
  await page.getByRole("button", { name: "Book room" }).click();

  await expect(page.getByRole("button", { name: "Book room" })).toHaveCount(0);

  await page.goto("/my-bookings");
  await expect(page.getByText(`${date} · 09:00–09:30`)).toBeVisible();
});
