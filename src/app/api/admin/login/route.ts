import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminPasswordConfigured,
  createAdminSessionCookie,
  verifyAdminPassword,
} from "@/lib/auth";
import { clientIp, isBrowserWriteAllowed, json } from "@/lib/http";
import { hitRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to sign in." }, 403);
  }
  if (!adminPasswordConfigured()) {
    return json({ error: "Admin access is locked until ADMIN_PASSWORD is configured." }, 503);
  }
  if (await hitRateLimit(`admin-login:${clientIp(request)}`, 8, 15 * 60 * 1000)) {
    return json({ error: "Too many sign-in attempts. Please wait and try again." }, 429);
  }

  let body: { password?: string };
  try {
    body = (await request.json()) as { password?: string };
  } catch {
    return json({ error: "Enter the admin password." }, 400);
  }

  if (!verifyAdminPassword((body.password ?? "").trim())) {
    return json({ error: "Incorrect password." }, 401);
  }

  const response = json({ ok: true });
  response.headers.append(
    "set-cookie",
    `${ADMIN_COOKIE}=${await createAdminSessionCookie()}; HttpOnly; Path=/; Max-Age=${adminCookieOptions().maxAge}; SameSite=Lax${adminCookieOptions().secure ? "; Secure" : ""}`,
  );
  return response;
}
