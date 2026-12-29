import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Welcome123!";
const AVA = "ava@roombook.test";
const BEN = "ben@roombook.test";

// Each run books on fresh weekdays far enough ahead that they never clash
// with the sample bookings or with earlier runs.
const base = 30 + Math.floor(Math.random() * 400);

function dayAhead(n: number, weekend = false): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + base + n);
  while ((d.getUTCDay() === 0 || d.getUTCDay() === 6) !== weekend) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function yesterday(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function signIn(page: Page, email: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/availability/);
  await expect(page.getByRole("heading", { name: "Room availability" })).toBeVisible();
}

async function setDay(page: Page, date: string) {
  await page.getByLabel("Day").fill(date);
}

async function openNewBooking(page: Page) {
  await page.getByRole("button", { name: "New booking" }).click();
  await expect(page.getByRole("dialog", { name: "New booking" })).toBeVisible();
}

async function pickRoom(page: Page, roomName: string) {
  await page.getByLabel("Room", { exact: true }).click();
  await page.getByRole("option", { name: roomName }).click();
}

async function fillBooking(
  page: Page,
  body: { room?: string; date?: string; start?: string; end?: string },
) {
  if (body.room) await pickRoom(page, body.room);
  if (body.date) await page.getByLabel("Date").fill(body.date);
  if (body.start !== undefined) await page.getByLabel("Start time").fill(body.start);
  if (body.end !== undefined) await page.getByLabel("End time").fill(body.end);
}

test("the day shows each room as a row of 30-minute slots from 08:00 to 18:00 [R3.1]", async ({ page }) => {
  await signIn(page, AVA);
  await setDay(page, dayAhead(0));
  await expect(page.getByRole("region", { name: "Atlas Room" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Harbour Room" })).toBeVisible();
  await expect(page.locator('[data-testid^="slot-r-atlas-"]')).toHaveCount(20);
  await expect(page.getByTestId("slot-r-atlas-08:00")).toBeVisible();
  await expect(page.getByTestId("slot-r-atlas-17:30")).toBeVisible();
});

test("a booked slot shows the owner's name on hover [R3.2]", async ({ page }) => {
  await signIn(page, AVA);
  const date = dayAhead(1);
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Atlas Room", date, start: "09:00", end: "09:30" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByTestId("slot-r-atlas-09:00").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Ava Thompson (you)");
});

test("a weekend day shows that rooms are not bookable instead of the grid [R3.3]", async ({ page }) => {
  await signIn(page, AVA);
  await setDay(page, dayAhead(2, true));
  await expect(page.getByText("Rooms are not bookable on weekends")).toBeVisible();
  await expect(page.locator('[data-testid^="slot-"]')).toHaveCount(0);
});

test("a valid booking is saved and shows in the day's grid [R4.1]", async ({ page }) => {
  await signIn(page, BEN);
  const date = dayAhead(3);
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Harbour Room", date, start: "10:00", end: "11:00" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByTestId("slot-r-harbour-10:00")).toHaveAttribute("aria-label", /booked by Ben Okafor/);
  await expect(page.getByTestId("slot-r-harbour-10:30")).toHaveAttribute("aria-label", /booked by Ben Okafor/);
});

test("an end time not after the start is refused [R4.2]", async ({ page }) => {
  await signIn(page, AVA);
  const date = dayAhead(4);
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Atlas Room", date, start: "10:00", end: "10:00" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("alert")).toHaveText("End time must be after start time");
});

test("an overlapping booking in the same room is refused [R4.3]", async ({ page }) => {
  await signIn(page, AVA);
  const date = dayAhead(5);
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Harbour Room", date, start: "14:00", end: "15:00" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await openNewBooking(page);
  await fillBooking(page, { room: "Harbour Room", date, start: "14:30", end: "15:30" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("alert")).toHaveText("This room is already booked for that time");
});

test("a booking in the past is refused [R4.4]", async ({ page }) => {
  await signIn(page, AVA);
  const date = yesterday();
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Atlas Room", date, start: "09:00", end: "10:00" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("alert")).toHaveText("Bookings cannot be in the past");
});

test("a blank start time is refused and its field is marked [R4.5]", async ({ page }) => {
  await signIn(page, AVA);
  await setDay(page, dayAhead(6));
  await openNewBooking(page);
  await fillBooking(page, { room: "Atlas Room", start: "", end: "10:00" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("alert")).toHaveText("Fill in every field");
  await expect(page.getByLabel("Start time")).toHaveAttribute("aria-invalid", "true");
});

test("a start time outside 08:00-18:00 or off the 30-minute step is refused [R4.6]", async ({ page }) => {
  await signIn(page, AVA);
  const date = dayAhead(7);
  await setDay(page, date);
  await openNewBooking(page);
  await fillBooking(page, { room: "Atlas Room", date, start: "07:30", end: "08:30" });
  await page.getByRole("button", { name: "Book room" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose a time between 08:00 and 18:00 in 30-minute steps");
});
