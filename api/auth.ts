import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { getDb, hashPassword } from "./_db";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const COOKIE = "rb_session";
const SESSION_DAYS = 30;

type Req = IncomingMessage & { body?: unknown };

function send(res: ServerResponse, status: number, body: unknown, cookie?: string) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  if (cookie) res.setHeader("set-cookie", cookie);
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

function readCookie(req: Req): string | null {
  const header = req.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function sessionCookie(token: string, maxAge: number) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

async function currentUser(token: string | null) {
  if (!token) return null;
  const db = await getDb();
  const result = await db.execute({
    sql: `SELECT users.id, users.name, users.email FROM sessions
          JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?`,
    args: [token],
  });
  const row = result.rows[0];
  if (!row) return null;
  return { id: String(row.id), name: String(row.name), email: String(row.email) };
}

export async function getSignedInUser(req: Req) {
  return currentUser(readCookie(req));
}

async function startSession(userId: string) {
  const db = await getDb();
  const token = randomBytes(32).toString("hex");
  await db.execute({
    sql: "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
    args: [token, userId, new Date().toISOString()],
  });
  return sessionCookie(token, SESSION_DAYS * 24 * 60 * 60);
}

async function signUp(req: Req, res: ServerResponse) {
  const body = await readBody(req);
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const missing = [
    !name && "name",
    !email && "email",
    !password && "password",
  ].filter(Boolean);
  if (missing.length > 0) {
    return send(res, 400, { error: "Fill in every field", fields: missing });
  }
  if (password.length < 8) {
    return send(res, 400, {
      error: "Password must be at least 8 characters",
      fields: ["password"],
    });
  }
  const db = await getDb();
  const existing = await db.execute({
    sql: "SELECT id FROM users WHERE email = ?",
    args: [email],
  });
  if (existing.rows.length > 0) {
    return send(res, 409, {
      error: "An account with this email already exists",
      fields: ["email"],
    });
  }
  const id = randomUUID();
  await db.execute({
    sql: "INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
    args: [id, name, email, await hashPassword(password), new Date().toISOString()],
  });
  const cookie = await startSession(id);
  return send(res, 201, { user: { id, name, email } }, cookie);
}

async function signIn(req: Req, res: ServerResponse) {
  const body = await readBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!email || !password) {
    return send(res, 400, {
      error: "Enter your email and password",
      fields: [!email && "email", !password && "password"].filter(Boolean),
    });
  }
  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT id, name, email, password_hash FROM users WHERE email = ?",
    args: [email],
  });
  const row = result.rows[0];
  const valid =
    !!row && (await verifyPassword(password, String(row.password_hash)));
  if (!row || !valid) {
    return send(res, 401, { error: "Email or password is incorrect" });
  }
  const id = String(row.id);
  const cookie = await startSession(id);
  return send(
    res,
    200,
    { user: { id, name: String(row.name), email: String(row.email) } },
    cookie,
  );
}

async function signOut(req: Req, res: ServerResponse) {
  const token = readCookie(req);
  if (token) {
    const db = await getDb();
    await db.execute({ sql: "DELETE FROM sessions WHERE token = ?", args: [token] });
  }
  return send(res, 200, { ok: true }, sessionCookie("", 0));
}

export default async function handler(req: Req, res: ServerResponse) {
  const action = new URL(req.url ?? "/", "http://localhost").searchParams.get("action");
  if (req.method === "GET" && action === "me") {
    return send(res, 200, { user: await currentUser(readCookie(req)) });
  }
  if (req.method !== "POST") {
    return send(res, 405, { error: "Method not allowed" });
  }
  if (action === "signup") return signUp(req, res);
  if (action === "signin") return signIn(req, res);
  if (action === "signout") return signOut(req, res);
  return send(res, 404, { error: "Not found" });
}
