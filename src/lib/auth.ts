import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isPublished } from "./mode";

const COOKIE = "bookclub_admin";
const MAX_AGE_SECONDS = 60 * 60 * 12;

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    ""
  );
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

function sign(payload: string): string {
  const secret = getSessionSecret();
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function createAdminSessionCookie(): Promise<string> {
  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `admin.${expires}`;
  const signature = sign(payload);
  return `${payload}.${signature}`;
}

export async function isValidAdminSession(token: string | undefined): Promise<boolean> {
  if (!token || !getSessionSecret()) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, expiresRaw, signature] = parts;
  if (role !== "admin") return false;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = sign(`${role}.${expiresRaw}`);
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
