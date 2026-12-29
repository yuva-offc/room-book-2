import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";

import { getDb } from "./_db";
import { getSignedInUser } from "./auth";

type Req = IncomingMessage & { body?: unknown };

const OPEN_MINUTES = 8 * 60;
const CLOSE_MINUTES = 18 * 60;
const HOURS_MESSAGE = "Choose a time between 08:00 and 18:00 in 30-minute steps";

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body !== undefined) return (req.body ?? {}) as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function isWeekend(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

function startMoment(date: string, time: string): Date {
  return new Date(`${date}T${time}:00Z`);
}

type SignedInUser = { id: string; name: string; email: string };

async function listDay(req: Req, res: ServerResponse, user: SignedInUser) {
  const date = new URL(req.url ?? "/", "http://localhost").searchParams.get("date") ?? "";
  if (!isDate(date)) {
    return send(res, 400, { error: "Choose a valid date", fields: ["date"] });
  }
  const db = await getDb();
  const rooms = await db.execute("SELECT id, name, capacity FROM rooms ORDER BY name");
  const bookings = await db.execute({
    sql: `SELECT bookings.id, bookings.room_id, bookings.user_id, bookings.start_time,
            bookings.end_time, users.name AS owner_name
          FROM bookings JOIN users ON users.id = bookings.user_id
          WHERE bookings.date = ? AND bookings.status = 'booked'
          ORDER BY bookings.start_time`,
    args: [date],
  });
  return send(res, 200, {
    date,
    weekend: isWeekend(date),
    rooms: rooms.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      capacity: Number(r.capacity),
    })),
    bookings: bookings.rows.map((b) => ({
      id: String(b.id),
      roomId: String(b.room_id),
      startTime: String(b.start_time),
      endTime: String(b.end_time),
      ownerName: String(b.owner_name),
      mine: String(b.user_id) === user.id,
    })),
  });
}

async function listMine(res: ServerResponse, user: SignedInUser) {
  const db = await getDb();
  const result = await db.execute({
    sql: `SELECT bookings.id, bookings.room_id, rooms.name AS room_name, bookings.date,
            bookings.start_time, bookings.end_time
          FROM bookings JOIN rooms ON rooms.id = bookings.room_id
          WHERE bookings.user_id = ? AND bookings.status = 'booked'`,
    args: [user.id],
  });
  const now = Date.now();
  const items = result.rows.map((b) => {
    const date = String(b.date);
    const startTime = String(b.start_time);
    return {
      id: String(b.id),
      roomId: String(b.room_id),
      roomName: String(b.room_name),
      date,
      startTime,
      endTime: String(b.end_time),
      upcoming: startMoment(date, startTime).getTime() > now,
    };
  });
  const key = (b: { date: string; startTime: string }) => `${b.date}T${b.startTime}`;
  items.sort((a, b) => {
    if (a.upcoming !== b.upcoming) return a.upcoming ? -1 : 1;
    return a.upcoming ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a));
  });
  return send(res, 200, { bookings: items });
}

async function createBooking(req: Req, res: ServerResponse, user: SignedInUser) {
  const body = await readBody(req);
  const roomId = String(body.roomId ?? "").trim();
  const date = String(body.date ?? "").trim();
  const startTime = String(body.startTime ?? "").trim();
  const endTime = String(body.endTime ?? "").trim();

  const blank = [
    !roomId && "roomId",
    !date && "date",
    !startTime && "startTime",
    !endTime && "endTime",
  ].filter(Boolean) as string[];
  if (blank.length > 0) {
    return send(res, 400, { error: "Fill in every field", fields: blank });
  }
  if (!isDate(date)) {
    return send(res, 400, { error: "Choose a valid date", fields: ["date"] });
  }
  if (!isTime(startTime) || !isTime(endTime)) {
    return send(res, 400, { error: HOURS_MESSAGE, fields: ["startTime", "endTime"] });
  }
  if (startMoment(date, startTime) <= new Date()) {
    return send(res, 400, {
      error: "Bookings cannot be in the past",
      fields: ["date", "startTime"],
    });
  }
  if (isWeekend(date)) {
    return send(res, 400, {
      error: "Rooms are not bookable on weekends",
      fields: ["date"],
    });
  }
  const start = minutesOf(startTime);
  const end = minutesOf(endTime);
  if (start >= end) {
    return send(res, 400, {
      error: "End time must be after start time",
      fields: ["endTime"],
    });
  }
  if (start < OPEN_MINUTES || end > CLOSE_MINUTES || start % 30 !== 0 || end % 30 !== 0) {
    return send(res, 400, { error: HOURS_MESSAGE, fields: ["startTime", "endTime"] });
  }

  const db = await getDb();
  const room = await db.execute({ sql: "SELECT id FROM rooms WHERE id = ?", args: [roomId] });
  if (room.rows.length === 0) {
    return send(res, 400, { error: "Choose a room", fields: ["roomId"] });
  }

  const tx = await db.transaction("write");
  try {
    const clash = await tx.execute({
      sql: `SELECT id FROM bookings
            WHERE room_id = ? AND date = ? AND status = 'booked'
              AND start_time < ? AND end_time > ?
            LIMIT 1`,
      args: [roomId, date, endTime, startTime],
    });
    if (clash.rows.length > 0) {
      await tx.rollback();
      return send(res, 409, {
        error: "This room is already booked for that time",
        fields: ["startTime", "endTime"],
      });
    }
    const id = randomUUID();
    await tx.execute({
      sql: `INSERT INTO bookings (id, room_id, user_id, date, start_time, end_time, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)`,
      args: [id, roomId, user.id, date, startTime, endTime, new Date().toISOString()],
    });
    await tx.commit();
    return send(res, 201, {
      booking: { id, roomId, date, startTime, endTime },
    });
  } catch (error) {
    await tx.rollback();
    throw error;
  }
}

async function cancelBooking(req: Req, res: ServerResponse, user: SignedInUser) {
  const body = await readBody(req);
  const id = String(body.id ?? "").trim();
  const db = await getDb();
  const found = await db.execute({
    sql: "SELECT user_id, date, start_time, status FROM bookings WHERE id = ?",
    args: [id],
  });
  const row = found.rows[0];
  if (!row) {
    return send(res, 404, { error: "Booking not found" });
  }
  if (String(row.user_id) !== user.id) {
    return send(res, 403, { error: "You can only cancel your own bookings" });
  }
  if (String(row.status) !== "booked") {
    return send(res, 409, { error: "This booking is already cancelled" });
  }
  if (startMoment(String(row.date), String(row.start_time)).getTime() <= Date.now()) {
    return send(res, 409, {
      error: "This booking has already started and cannot be cancelled",
    });
  }
  await db.execute({
    sql: "UPDATE bookings SET status = 'cancelled' WHERE id = ?",
    args: [id],
  });
  return send(res, 200, { ok: true });
}

export default async function handler(req: Req, res: ServerResponse) {
  const user = await getSignedInUser(req);
  if (!user) {
    return send(res, 401, { error: "Sign in to continue" });
  }
  const action = new URL(req.url ?? "/", "http://localhost").searchParams.get("action");
  if (req.method === "GET" && action === "day") return listDay(req, res, user);
  if (req.method === "GET" && action === "mine") return listMine(res, user);
  if (req.method === "POST" && action === "create") return createBooking(req, res, user);
  if (req.method === "POST" && action === "cancel") return cancelBooking(req, res, user);
  return send(res, 404, { error: "Not found" });
}
