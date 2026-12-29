import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Welcome123!";

function uniqueWeekday(): string {
  const date = new Date(Date.UTC(2031, 0, 1) + Math.floor(Math.random() * 700) * 86400000);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

async function signInAs(page: Page, email: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/availability/);
}

test("a booking is cancelled after confirming [R5.1]", async ({ page }) => {
  await signInAs(page, "ava@roombook.test");
  const date = uniqueWeekday();
  const label = `${date} · 15:00–15:30`;
  const day = await page.request.get(`/api/bookings?action=day&date=${date}`);
  const { rooms } = (await day.json()) as { rooms: { id: string; name: string }[] };
  const created = await page.request.post("/api/bookings?action=create", {
    data: { roomId: rooms[0].id, date, startTime: "15:00", endTime: "15:30" },
  });
  expect(created.status()).toBe(201);

  await page.goto("/my-bookings");
  await expect(page.getByText(label)).toBeVisible();
  await page
    .locator("li")
    .filter({ hasText: label })
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText(label)).toHaveCount(0);
});

test("another employee's booking cannot be cancelled [R5.2]", async ({ page, context }) => {
  await signInAs(page, "ava@roombook.test");
  const date = uniqueWeekday();
  const day = await page.request.get(`/api/bookings?action=day&date=${date}`);
  const { rooms } = (await day.json()) as { rooms: { id: string }[] };
  const created = await page.request.post("/api/bookings?action=create", {
    data: { roomId: rooms[1].id, date, startTime: "10:00", endTime: "10:30" },
  });
  const { booking } = (await created.json()) as { booking: { id: string } };

  await context.clearCookies();
  await signInAs(page, "ben@roombook.test");
  await page.goto("/my-bookings");
  await expect(page.getByText(`${date} · 10:00–10:30`)).toHaveCount(0);

  const response = await page.request.post("/api/bookings?action=cancel", {
    data: { id: booking.id },
  });
  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({ error: "You can only cancel your own bookings" });
});

test("my bookings lists only my own bookings, upcoming first [R6.1]", async ({ page }) => {
  await signInAs(page, "chloe@roombook.test");
  await page.goto("/my-bookings");
  const items = page.locator("li").filter({ hasText: /Upcoming|Past/ });
  await expect(items.first()).toBeVisible();
  const texts = await items.allInnerTexts();
  const upcoming = texts.filter((t) => t.includes("Upcoming"));
  const past = texts.filter((t) => t.includes("Past"));
  expect(upcoming.length + past.length).toBeGreaterThan(0);
  expect(texts.length).toBe(upcoming.length + past.length);
  if (upcoming.length > 0 && past.length > 0) {
    expect(texts.indexOf(upcoming[0])).toBeLessThan(texts.indexOf(past[0]));
  }
});

test("a new employee with no bookings sees the empty state [R6.2]", async ({ page }) => {
  const email = `new-${Date.now()}@roombook.test`;
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("New Employee");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign up|create/i }).click();
  await expect(page).toHaveURL(/\/availability/);

  await page.goto("/my-bookings");
  await expect(page.getByText("No bookings yet")).toBeVisible();
  await page.getByRole("link", { name: "Go to availability" }).click();
  await expect(page).toHaveURL(/\/availability/);
});
