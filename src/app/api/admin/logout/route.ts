import { ADMIN_COOKIE, adminCookieOptions } from "@/lib/auth";
import { isBrowserWriteAllowed, json } from "@/lib/http";

export async function POST(request: Request) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to sign out." }, 403);
  }
  const response = json({ ok: true });
  response.headers.append(
    "set-cookie",
    `${ADMIN_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${adminCookieOptions().secure ? "; Secure" : ""}`,
  );
  return response;
}
