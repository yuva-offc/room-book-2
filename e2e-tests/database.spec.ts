import { test, expect } from "@playwright/test";
import { createClient } from "@libsql/client";
import { getDb } from "../api/_db";

async function counts(db: ReturnType<typeof createClient>) {
  const read = async (table: string) =>
    Number((await db.execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);
  return {
    users: await read("users"),
    rooms: await read("rooms"),
    bookings: await read("bookings"),
  };
}

function databaseUrl() {
  return (
    process.env.TURSO_DATABASE_URL ||
    `file:${process.env.BOLT_DATABASE_FILE ?? "data.db"}`
  );
}

test("first run creates three employees, two rooms and five bookings [R7.1]", async () => {
  const db = await getDb();
  expect(await counts(db)).toEqual({ users: 3, rooms: 2, bookings: 5 });
});

test("data already stored is kept when the database is opened again [R7.2]", async () => {
  const db = await getDb();
  const before = await counts(db);
  const marker = `restart-check-${Date.now()}`;
  await db.execute({
    sql: "INSERT INTO bookings (id, room_id, user_id, date, start_time, end_time, status, created_at) VALUES (?, 'r-atlas', 'u-ava', '2099-01-05', '08:00', '08:30', 'booked', ?)",
    args: [marker, new Date().toISOString()],
  });

  const reopened = createClient({
    url: databaseUrl(),
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
  const after = await counts(reopened);
  const kept = await reopened.execute({
    sql: "SELECT id FROM bookings WHERE id = ?",
    args: [marker],
  });
  await reopened.execute({ sql: "DELETE FROM bookings WHERE id = ?", args: [marker] });
  reopened.close();

  expect(after.users).toBe(before.users);
  expect(after.rooms).toBe(before.rooms);
  expect(after.bookings).toBe(before.bookings + 1);
  expect(kept.rows.length).toBe(1);
});
