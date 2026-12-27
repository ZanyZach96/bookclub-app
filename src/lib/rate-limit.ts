import { sql } from "./db";

export async function hitRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const now = new Date();
  const rows = await sql<{ count: number; window_start: string | Date }>(
    "select count, window_start from rate_limits where key = $1",
    [key],
  );
  const existing = rows[0];
  if (!existing) {
    await sql(
      "insert into rate_limits (key, count, window_start) values ($1, 1, $2) on conflict (key) do update set count = rate_limits.count + 1",
      [key, now.toISOString()],
    );
    return false;
  }
  const started = new Date(existing.window_start).getTime();
  if (Number.isNaN(started) || now.getTime() - started > windowMs) {
    await sql(
      "update rate_limits set count = 1, window_start = $2 where key = $1",
      [key, now.toISOString()],
    );
    return false;
  }
  if (existing.count >= limit) return true;
  await sql("update rate_limits set count = count + 1 where key = $1", [key]);
  return false;
}
