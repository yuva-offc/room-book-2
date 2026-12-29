import { createClient, type Client } from "@libsql/client";
import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
`;

function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seed(db: Client): Promise<void> {
  const now = new Date().toISOString();
  const passwordHash = await hashPassword("Welcome123!");
  const users = [
    ["u-ava", "Ava Thompson", "ava@roombook.test"],
    ["u-ben", "Ben Okafor", "ben@roombook.test"],
    ["u-chloe", "Chloe Martin", "chloe@roombook.test"],
  ];
  for (const [id, name, email] of users) {
    await db.execute({
      sql: "INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, name, email, passwordHash, now],
    });
  }
  await db.execute({
    sql: "INSERT INTO rooms (id, name, capacity) VALUES (?, ?, ?), (?, ?, ?)",
    args: ["r-atlas", "Atlas Room", 6, "r-harbour", "Harbour Room", 10],
  });
  const bookings = [
    ["b-1", "r-atlas", "u-ava", dateOffset(1), "09:00", "10:00"],
    ["b-2", "r-atlas", "u-ben", dateOffset(1), "13:00", "14:30"],
    ["b-3", "r-harbour", "u-chloe", dateOffset(1), "10:00", "11:00"],
    ["b-4", "r-harbour", "u-ava", dateOffset(2), "15:00", "16:00"],
    ["b-5", "r-atlas", "u-chloe", dateOffset(3), "11:30", "12:30"],
  ];
  for (const b of bookings) {
    await db.execute({
      sql: "INSERT INTO bookings (id, room_id, user_id, date, start_time, end_time, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)",
      args: [...b, now],
    });
  }
}

let clientPromise: Promise<Client> | null = null;

export function getDb(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const url =
        process.env.TURSO_DATABASE_URL ||
        `file:${process.env.BOLT_DATABASE_FILE ?? "data.db"}`;
      const db = createClient({
        url,
        authToken: process.env.TURSO_AUTH_TOKEN || undefined,
      });
      await db.executeMultiple(SCHEMA);
      const count = await db.execute("SELECT COUNT(*) AS n FROM users");
      if (Number(count.rows[0].n) === 0) {
        await seed(db);
      }
      return db;
    })();
    clientPromise.catch(() => {
      clientPromise = null;
    });
  }
  return clientPromise;
}
