import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";
import { isPublished } from "./mode";

const COOKIE = "bookclub_admin";
const MAX_AGE_SECONDS = 60 * 60 * 12;

async function getSessionSecret(): Promise<string> {
  const rows = await sql<{ value: string }>(
    "select value from app_kv where key = $1",
    ["admin_session_secret"],
  );
  if (rows[0]?.value) return rows[0].value;
  const secret = randomBytes(32).toString("hex");
  await sql(
    "insert into app_kv (key, value) values ($1, $2) on conflict (key) do nothing",
    ["admin_session_secret", secret],
  );
  const stored = await sql<{ value: string }>(
    "select value from app_kv where key = $1",
    ["admin_session_secret"],
  );
  return stored[0]?.value || secret;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? "";
}

export function adminPasswordConfigured(): boolean {
  return getAdminPassword().length > 0;
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  if (!expected) return false;
  return safeEqual(candidate.trim(), expected);
}

async function sign(payload: string): Promise<string> {
  const secret = await getSessionSecret();
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function createAdminSessionCookie(): Promise<string> {
  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `admin.${expires}`;
  const signature = await sign(payload);
  return `${payload}.${signature}`;
}

export async function isValidAdminSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, expiresRaw, signature] = parts;
  if (role !== "admin") return false;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = await sign(`${role}.${expiresRaw}`);
  return safeEqual(signature, expected);
}

export async function readAdminSession(): Promise<boolean> {
  if (!adminPasswordConfigured()) return false;
  const store = await cookies();
  return isValidAdminSession(store.get(COOKIE)?.value);
}

export async function requireAdminApi(): Promise<Response | null> {
  if (!adminPasswordConfigured()) {
    return Response.json(
      {
        error: isPublished()
          ? "Admin access is locked until ADMIN_PASSWORD is configured."
          : "Admin access is locked until ADMIN_PASSWORD is set.",
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
  if (!(await readAdminSession())) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }
  return null;
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isPublished() || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}

export { COOKIE as ADMIN_COOKIE };
