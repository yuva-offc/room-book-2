import { test, expect, type APIRequestContext, type Playwright } from "@playwright/test";
import { createClient } from "@libsql/client";

const PASSWORD = "Welcome123!";
const AVA = "ava@roombook.test";
const BEN = "ben@roombook.test";
const ATLAS = "r-atlas";

// Each run books on fresh weekdays far enough ahead that they never clash
// with the sample bookings or with earlier runs.
const base = 30 + Math.floor(Math.random() * 400);

function weekdayAhead(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + base + n);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function yesterday(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function signedInAs(
  playwright: Playwright,
  baseURL: string | undefined,
  email: string,
): Promise<APIRequestContext> {
  const ctx = await playwright.request.newContext({ baseURL });
  const res = await ctx.post("/api/auth?action=signin", {
    data: { email, password: PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
  return ctx;
}

async function book(
  ctx: APIRequestContext,
  body: Record<string, string>,
) {
  return ctx.post("/api/bookings?action=create", { data: body });
}

test("a valid booking is saved and shows in the day's grid [R4.1]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const date = weekdayAhead(0);
  const res = await book(ava, { roomId: ATLAS, date, startTime: "09:00", endTime: "09:30" });
  expect(res.status()).toBe(201);

  const day = await ava.get(`/api/bookings?action=day&date=${date}`);
  const body = await day.json();
  expect(body.bookings.some((b: { startTime: string; roomId: string }) =>
    b.startTime === "09:00" && b.roomId === ATLAS)).toBeTruthy();

  const mine = await ava.get("/api/bookings?action=mine");
  const list = (await mine.json()).bookings as { date: string; startTime: string }[];
  expect(list.some((b) => b.date === date && b.startTime === "09:00")).toBeTruthy();
});

test("a booking whose end is not after its start is refused [R4.2]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const res = await book(ava, { roomId: ATLAS, date: weekdayAhead(1), startTime: "10:00", endTime: "10:00" });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe("End time must be after start time");
});

test("an overlapping booking in the same room is refused [R4.3]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  let date = weekdayAhead(2);
  let first = await book(ava, { roomId: ATLAS, date, startTime: "09:00", endTime: "10:00" });
  // An earlier run may already hold this slot, so move on to the next free weekday.
  for (let n = 3; first.status() === 409 && n < 80; n++) {
    date = weekdayAhead(n);
    first = await book(ava, { roomId: ATLAS, date, startTime: "09:00", endTime: "10:00" });
  }
  expect(first.status()).toBe(201);
  const clash = await book(ava, { roomId: ATLAS, date, startTime: "09:30", endTime: "10:30" });
  expect(clash.status()).toBe(409);
  expect((await clash.json()).error).toBe("This room is already booked for that time");
});

test("a booking in the past is refused [R4.4]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const res = await book(ava, { roomId: ATLAS, date: yesterday(), startTime: "09:00", endTime: "10:00" });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe("Bookings cannot be in the past");
});

test("a booking with a blank room, date or time is refused and marks the empty field [R4.5]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const res = await book(ava, { roomId: "", date: weekdayAhead(3), startTime: "09:00", endTime: "10:00" });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.fields).toContain("roomId");
});

test("a time outside 08:00-18:00 or off the 30-minute step is refused [R4.6]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const date = weekdayAhead(4);
  const early = await book(ava, { roomId: ATLAS, date, startTime: "07:30", endTime: "08:30" });
  expect(early.status()).toBe(400);
  expect((await early.json()).error).toBe("Choose a time between 08:00 and 18:00 in 30-minute steps");
  const offStep = await book(ava, { roomId: ATLAS, date, startTime: "09:15", endTime: "10:00" });
  expect(offStep.status()).toBe(400);
  expect((await offStep.json()).error).toBe("Choose a time between 08:00 and 18:00 in 30-minute steps");
});

test("the owner can cancel their own upcoming booking [R5.1]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const date = weekdayAhead(5);
  const created = await book(ava, { roomId: ATLAS, date, startTime: "11:00", endTime: "11:30" });
  const { booking } = await created.json();

  const res = await ava.post("/api/bookings?action=cancel", { data: { id: booking.id } });
  expect(res.status()).toBe(200);

  const day = await ava.get(`/api/bookings?action=day&date=${date}`);
  const ids = (await day.json()).bookings.map((b: { id: string }) => b.id);
  expect(ids).not.toContain(booking.id);
});

test("another employee cannot cancel a booking [R5.2]", async ({ playwright, baseURL }) => {
  const ava = await signedInAs(playwright, baseURL, AVA);
  const ben = await signedInAs(playwright, baseURL, BEN);
  const created = await book(ava, { roomId: ATLAS, date: weekdayAhead(6), startTime: "14:00", endTime: "14:30" });
  const { booking } = await created.json();

  const res = await ben.post("/api/bookings?action=cancel", { data: { id: booking.id } });
  expect(res.status()).toBe(403);
  expect((await res.json()).error).toBe("You can only cancel your own bookings");
});

test("My Bookings lists only the signed-in employee's bookings, upcoming first [R6.1]", async ({ playwright, baseURL }) => {
  const ben = await signedInAs(playwright, baseURL, BEN);
  const res = await ben.get("/api/bookings?action=mine");
  expect(res.status()).toBe(200);
  const list = (await res.json()).bookings as { upcoming: boolean; date: string; startTime: string }[];
  const flags = list.map((b) => b.upcoming);
  const firstPast = flags.indexOf(false);
  if (firstPast !== -1) {
    expect(flags.slice(firstPast).every((f) => f === false)).toBeTruthy();
  }
  const upcomingDates = list.filter((b) => b.upcoming).map((b) => `${b.date}T${b.startTime}`);
  expect([...upcomingDates].sort()).toEqual(upcomingDates);
});

test("an employee with no bookings gets an empty list [R6.2]", async ({ playwright, baseURL }) => {
  const ctx = await playwright.request.newContext({ baseURL });
  const email = `empty-${Date.now()}@example.com`;
  const signup = await ctx.post("/api/auth?action=signup", {
    data: { name: "No Bookings", email, password: PASSWORD },
  });
  expect(signup.status()).toBe(201);
  const res = await ctx.get("/api/bookings?action=mine");
  expect((await res.json()).bookings).toEqual([]);
});

test("a booking whose start has passed cannot be cancelled [R5.3]", async ({ playwright, baseURL }) => {
  // Bookings in the past are refused at creation, so a started booking is
  // inserted straight into this run's isolated test database file.
  const ava = await signedInAs(playwright, baseURL, AVA);
  const db = createClient({ url: `file:${process.env.BOLT_DATABASE_FILE ?? "data.db"}` });
  const id = `started-${Date.now()}`;
  await db.execute({
    sql: `INSERT INTO bookings (id, room_id, user_id, date, start_time, end_time, status, created_at)
          VALUES (?, 'r-atlas', 'u-ava', ?, '09:00', '09:30', 'booked', ?)`,
    args: [id, yesterday(), new Date().toISOString()],
  });
  db.close();

  const res = await ava.post("/api/bookings?action=cancel", { data: { id } });
  expect(res.status()).toBe(409);
  expect((await res.json()).error).toBe("This booking has already started and cannot be cancelled");
});
