import { createHash, timingSafeEqual } from "node:crypto";
import { parseMailbox, upsertInboundEmail } from "@/lib/member-mail";

export const runtime = "nodejs";

const MAX_MESSAGES = 100;
const MAX_BODY_CHARS = 1_500_000;
const MAX_ID = 200;
const MAX_FROM = 500;
const MAX_SUBJECT = 998;
const MAX_TEXT = 100_000;
const MAX_HTML = 200_000;

type IngestMessage = {
  id?: unknown;
  threadId?: unknown;
  from?: unknown;
  to?: unknown;
  cc?: unknown;
  subject?: unknown;
  date?: unknown;
  text?: unknown;
  html?: unknown;
};

function tokensMatch(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asAddressList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  if (typeof value === "string" && value.trim()) return [value];
  return [];
}

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? "";
}

export async function POST(request: Request) {
  const expected = process.env.INBOUND_SYNC_TOKEN?.trim() ?? "";
  if (!expected) {
    return Response.json(
      { error: "INBOUND_SYNC_TOKEN is not configured." },
      { status: 503 },
    );
  }

  const provided = bearerToken(request);
  if (!provided || !tokensMatch(provided, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) {
    return Response.json({ error: "Request body is too large." }, { status: 413 });
  }

  let body: { messages?: unknown };
  try {
    body = JSON.parse(raw) as { messages?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!Array.isArray(body.messages)) {
    return Response.json({ error: "messages must be an array." }, { status: 400 });
  }
  if (body.messages.length > MAX_MESSAGES) {
    return Response.json(
      { error: `A maximum of ${MAX_MESSAGES} messages is allowed.` },
      { status: 400 },
    );
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const item of body.messages as IngestMessage[]) {
    const id = asString(item.id).trim();
    const from = asString(item.from).trim();
    const subject = asString(item.subject);
    const text = asString(item.text);
    const html = asString(item.html);
    const date = asString(item.date).trim();
    if (
      !id ||
      id.length > MAX_ID ||
      !from ||
      from.length > MAX_FROM ||
      subject.length > MAX_SUBJECT ||
      text.length > MAX_TEXT ||
      html.length > MAX_HTML
    ) {
      skipped += 1;
      continue;
    }

    const sender = parseMailbox(from);
    if (!sender.email || !sender.email.includes("@")) {
      skipped += 1;
      continue;
    }

    const receivedAt = date && !Number.isNaN(Date.parse(date))
      ? new Date(date).toISOString()
      : new Date().toISOString();
    const toEmails = [
      ...asAddressList(item.to),
      ...asAddressList(item.cc),
    ];

    const result = await upsertInboundEmail({
      resendEmailId: `gmail:${id}`,
      fromEmail: sender.email,
      fromName: sender.name,
      toEmails: toEmails.length > 0 ? toEmails : ["club@bookend.vc"],
      subject,
      textBody: text,
      htmlBody: html || null,
      receivedAt,
      source: "gmail",
      threadId: asString(item.threadId).trim() || null,
      rawJson: JSON.stringify({
        id,
        threadId: item.threadId ?? null,
        from,
        to: item.to ?? null,
        cc: item.cc ?? null,
        subject,
        date: receivedAt,
      }),
    });

    if (result === "inserted") inserted += 1;
    else if (result === "updated") updated += 1;
    else skipped += 1;
  }

  return Response.json({ inserted, updated, skipped });
}
